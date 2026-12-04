// deno test supabase/functions/_shared/historicoDeEnvio_test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { formasDoDestino, gravarEnvioNaConversaExistente, trazerDisparosParaAConversa } from "./historicoDeEnvio.ts";

type Linha = Record<string, unknown>;
type Filtro = (l: Linha) => boolean;

/** Só o formato que historicoDeEnvio.ts usa: `col.eq.valor,col.is.null`. */
function casaOr(linha: Linha, expressao: string): boolean {
  const achado = expressao.match(/^(\w+)\.eq\.([^,]+),\1\.is\.null$/);
  if (!achado) throw new Error(`filtro .or fora do esperado: ${expressao}`);
  return linha[achado[1]] === null || linha[achado[1]] === achado[2];
}

/** Banco em memória com as operações que o histórico faz. `falharInsertEm` simula erro do banco. */
function bancoDeMentira(tabelas: Record<string, Linha[]>, falharInsertEm: string | null = null): SupabaseClient {
  const consulta = (tabela: string) => {
    const filtros: Filtro[] = [];
    let mudanca: Linha | null = null;
    let erro: { message: string } | null = null;
    const achadas = () => (tabelas[tabela] ?? []).filter((l) => filtros.every((f) => f(l)));
    const resultado = () => {
      const linhas = achadas();
      if (mudanca) linhas.forEach((l) => Object.assign(l, mudanca));
      return { data: erro ? null : linhas, error: erro };
    };
    const q = {
      select: () => q,
      eq: (c: string, v: unknown) => (filtros.push((l) => l[c] === v), q),
      is: (c: string, v: unknown) => (filtros.push((l) => (l[c] ?? null) === v), q),
      in: (c: string, vs: unknown[]) => (filtros.push((l) => vs.includes(l[c])), q),
      not: (c: string, _op: string, v: unknown) => (filtros.push((l) => (l[c] ?? null) !== v), q),
      gte: (c: string, v: string) => (filtros.push((l) => String(l[c]) >= v), q),
      or: (expressao: string) => (filtros.push((l) => casaOr(l, expressao)), q),
      order: () => q,
      limit: () => q,
      update: (valores: Linha) => (mudanca = valores, q),
      insert: (novas: Linha | Linha[]) => {
        if (tabela === falharInsertEm) erro = { message: "banco fora do ar" };
        else (tabelas[tabela] ??= []).push(...(Array.isArray(novas) ? novas : [novas]));
        filtros.push(() => false);
        return q;
      },
      maybeSingle: () => Promise.resolve({ data: achadas()[0] ?? null, error: null }),
      then: (ok: (r: { data: Linha[] | null; error: { message: string } | null }) => unknown) => Promise.resolve(resultado()).then(ok),
    };
    return q;
  };
  return { from: consulta } as unknown as SupabaseClient;
}

const ORG = "org-1";
const agora = new Date("2026-11-13T15:00:00Z");
const disparo = (id: string, mais: Linha = {}): Linha => ({
  id, org_id: ORG, status: "sent", phone_number: "5511999998888", conversation_id: null, channel_account_id: "conta-1",
  sent_content: `Olá, mensagem ${id}`, provider_message_id: `wamid.${id}`, sent_at: "2026-11-12T10:00:00Z", ...mais,
});
const envio = {
  orgId: ORG, contaId: "conta-1", provider: "meta_official", canal: "whatsapp", destino: "5511999998888",
  conteudo: "Olá Ana, sua matrícula abriu.", providerMessageId: "wamid.1", enviadoEm: "2026-11-13T14:00:00Z",
};
const conversa = (mais: Linha = {}): Linha => ({
  id: "conv-1", org_id: ORG, channel: "whatsapp", provider: "meta_official", phone_number: "5511999998888",
  channel_account_id: "conta-1", ...mais,
});

Deno.test("destino com e sem o + na frente é o mesmo destino", () => {
  assertEquals(formasDoDestino("5511999998888"), ["5511999998888", "+5511999998888"]);
  assertEquals(formasDoDestino("+5511999998888"), ["+5511999998888", "5511999998888"]);
});

Deno.test("contato que já tem conversa com o número: o disparo entra nela, com o horário do envio", async () => {
  const tabelas = { conversations: [conversa()], conversation_messages: [] as Linha[] };
  assertEquals(await gravarEnvioNaConversaExistente(bancoDeMentira(tabelas), envio), "conv-1");
  assertEquals(tabelas.conversation_messages, [{
    conversation_id: "conv-1", org_id: ORG, direction: "outbound", content: envio.conteudo,
    provider_message_id: "wamid.1", type: "text", status: "sent", sent_at: envio.enviadoEm, origem: "campanha",
  }]);
  assertEquals(tabelas.conversations[0].last_message_preview, envio.conteudo);
});

Deno.test("contato sem conversa: nada é criado e o disparo espera a resposta do lead", async () => {
  const tabelas = { conversations: [] as Linha[], conversation_messages: [] as Linha[] };
  assertEquals(await gravarEnvioNaConversaExistente(bancoDeMentira(tabelas), envio), null);
  assertEquals(tabelas.conversations.length + tabelas.conversation_messages.length, 0);
});

Deno.test("conversa de outro número, de outro provedor ou de outra organização não recebe o disparo", async () => {
  for (const outra of [{ channel_account_id: "conta-2" }, { provider: "evolution" }, { org_id: "org-2" }, { phone_number: "5511900000000" }]) {
    const tabelas = { conversations: [conversa(outra)], conversation_messages: [] as Linha[] };
    assertEquals(await gravarEnvioNaConversaExistente(bancoDeMentira(tabelas), envio), null);
    assertEquals(tabelas.conversation_messages.length, 0);
  }
});

Deno.test("erro ao gravar não vira exceção: a mensagem já saiu", async () => {
  const tabelas = { conversations: [conversa()], conversation_messages: [] as Linha[] };
  assertEquals(await gravarEnvioNaConversaExistente(bancoDeMentira(tabelas, "conversation_messages"), envio), null);
});

Deno.test("conversa nova: traz os disparos do lead que ainda não estavam em conversa, em ordem de envio", async () => {
  const tabelas = {
    campaign_recipients: [
      disparo("b", { sent_at: "2026-11-12T10:00:00Z" }),
      disparo("a", { sent_at: "2026-11-10T09:00:00Z", phone_number: "+5511999998888" }),
      disparo("ja-anexado", { conversation_id: "conv-antiga" }),
      disparo("falhou", { status: "failed" }),
      disparo("outro-numero", { phone_number: "5511900000000" }),
      disparo("outra-org", { org_id: "org-2" }),
      disparo("antigo-demais", { sent_at: "2026-09-01T10:00:00Z" }),
      disparo("sem-texto", { sent_content: null }),
      disparo("outro-numero-da-empresa", { channel_account_id: "conta-2" }),
      disparo("sem-numero-gravado", { channel_account_id: null, sent_at: "2026-11-13T08:00:00Z" }),
    ],
    conversation_messages: [] as Linha[],
  };
  const trazidos = await trazerDisparosParaAConversa(bancoDeMentira(tabelas), { orgId: ORG, conversationId: "conv-9", destino: "5511999998888", contaId: "conta-1", agora });
  assertEquals(trazidos, 3);
  assertEquals(tabelas.conversation_messages.map((m) => [m.content, m.sent_at, m.conversation_id]), [
    ["Olá, mensagem a", "2026-11-10T09:00:00Z", "conv-9"],
    ["Olá, mensagem b", "2026-11-12T10:00:00Z", "conv-9"],
    ["Olá, mensagem sem-numero-gravado", "2026-11-13T08:00:00Z", "conv-9"],
  ]);
  assertEquals(tabelas.conversation_messages.every((m) => m.origem === "campanha"), true);
  assertEquals(tabelas.campaign_recipients.filter((r) => r.conversation_id === "conv-9").map((r) => r.id).sort(), ["a", "b", "sem-numero-gravado"]);
});

Deno.test("segunda mensagem simultânea do lead não grava o mesmo disparo de novo", async () => {
  const tabelas = { campaign_recipients: [disparo("a")], conversation_messages: [] as Linha[] };
  const admin = bancoDeMentira(tabelas);
  const alvo = { orgId: ORG, conversationId: "conv-9", destino: "5511999998888", contaId: "conta-1", agora };
  assertEquals(await trazerDisparosParaAConversa(admin, alvo), 1);
  assertEquals(await trazerDisparosParaAConversa(admin, alvo), 0);
  assertEquals(tabelas.conversation_messages.length, 1);
});

Deno.test("se as mensagens não entram, a reserva volta e a próxima conversa tenta de novo", async () => {
  const tabelas = { campaign_recipients: [disparo("a")], conversation_messages: [] as Linha[] };
  const trazidos = await trazerDisparosParaAConversa(bancoDeMentira(tabelas, "conversation_messages"), { orgId: ORG, conversationId: "conv-9", destino: "5511999998888", contaId: "conta-1", agora });
  assertEquals(trazidos, 0);
  assertEquals(tabelas.campaign_recipients[0].conversation_id, null);
});
