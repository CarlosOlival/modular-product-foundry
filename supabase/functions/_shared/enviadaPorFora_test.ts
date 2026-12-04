// deno test supabase/functions/_shared/enviadaPorFora_test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { type EnviadaPorFora, gravarEnviadaPorFora } from "./enviadaPorFora.ts";

type Linha = Record<string, unknown>;
interface Chamada { tabela: string; operacao: string; dados?: Linha; filtros: string[] }

/**
 * Banco de mentira: responde a cada consulta conforme a tabela, a operação e
 * os filtros, e guarda o que foi pedido para o teste conferir.
 */
function bancoDeTeste(responder: (c: Chamada) => { data?: unknown; error?: { message: string; code?: string } | null }) {
  const chamadas: Chamada[] = [];
  const from = (tabela: string) => {
    const chamada: Chamada = { tabela, operacao: "select", filtros: [] };
    chamadas.push(chamada);
    // A tabela dos envios automáticos é lida linha a linha; as outras, em lista.
    const vazio = () => (tabela === "whatsapp_envios_do_crm" ? null : []);
    const resposta = () => {
      const dada = responder(chamada);
      return { error: null, ...dada, data: dada.data === undefined ? vazio() : dada.data };
    };
    const consulta: Record<string, unknown> = {
      then: (resolver: (r: unknown) => unknown) => Promise.resolve(resposta()).then(resolver),
      maybeSingle: () => Promise.resolve(resposta()),
    };
    for (const operacao of ["insert", "update"]) {
      consulta[operacao] = (dados: Linha) => { chamada.operacao = operacao; chamada.dados = dados; return consulta; };
    }
    for (const filtro of ["select", "eq", "in", "is", "not", "neq", "gte", "or", "order", "limit"]) {
      consulta[filtro] = (...args: unknown[]) => { chamada.filtros.push(`${filtro}:${args.join(",")}`); return consulta; };
    }
    return consulta;
  };
  return { admin: { from } as unknown as SupabaseClient, chamadas };
}

const enviada = (extra: Partial<EnviadaPorFora> = {}): EnviadaPorFora => ({
  orgId: "org-1", conversaId: "conv-1", ids: ["wamid.1", "interno-1"],
  conteudo: { tipo: "text", texto: "Te ligo às 15h", previa: "Te ligo às 15h" },
  origem: "celular", enviadaEm: "2026-11-15T12:00:00.000Z",
  guardarMidia: () => Promise.resolve(null), ...extra,
});

const SEM_ESPERA = 0;
const porId = (c: Chamada) => c.tabela === "conversation_messages" && c.filtros.some((f) => f.startsWith("in:provider_message_id"));

Deno.test("gravarEnviadaPorFora: mensagem digitada fora do CRM entra na conversa com a hora do envio", async () => {
  const { admin, chamadas } = bancoDeTeste(() => ({}));
  assertEquals(await gravarEnviadaPorFora(admin, enviada(), SEM_ESPERA), "mensagem do celular gravada");

  const gravada = chamadas.find((c) => c.operacao === "insert")!.dados!;
  assertEquals(
    [gravada.direction, gravada.content, gravada.provider_message_id, gravada.origem, gravada.sent_at, gravada.media_url],
    ["outbound", "Te ligo às 15h", "wamid.1", "celular", "2026-11-15T12:00:00.000Z", null],
  );
  // A prévia só muda se a conversa não tiver mensagem mais nova que esta.
  const previa = chamadas.find((c) => c.tabela === "conversations" && c.operacao === "update")!;
  assertEquals(previa.dados!.last_message_preview, "Te ligo às 15h");
  assertEquals(previa.filtros.some((f) => f.includes('last_message_at.lte."2026-11-15T12:00:00.000Z"')), true);
});

Deno.test("gravarEnviadaPorFora: o que o CRM já gravou com qualquer um dos ids não entra de novo", async () => {
  const { admin, chamadas } = bancoDeTeste((c) => ({
    data: porId(c) ? [{ id: "m1", content: "Te ligo às 15h", type: "text", provider_message_id: "interno-1" }] : undefined,
  }));
  assertEquals(await gravarEnviadaPorFora(admin, enviada(), SEM_ESPERA), "eco de mensagem enviada pelo CRM");
  assertEquals(chamadas.some((c) => c.operacao !== "select"), false);
});

Deno.test("gravarEnviadaPorFora: envio recente do CRM sem id recebe o id, sem nascer outra mensagem", async () => {
  const { admin, chamadas } = bancoDeTeste((c) => ({
    data: c.operacao === "select" && c.tabela === "conversation_messages" && !porId(c)
      ? [{ id: "m7", content: "Te ligo às 15h", type: "text", provider_message_id: null }] : undefined,
  }));
  assertEquals(await gravarEnviadaPorFora(admin, enviada(), SEM_ESPERA), "eco de mensagem enviada pelo CRM (id completado)");
  const completou = chamadas.find((c) => c.operacao === "update")!;
  assertEquals([completou.tabela, completou.dados, completou.filtros.includes("eq:id,m7")],
    ["conversation_messages", { provider_message_id: "wamid.1" }, true]);
  assertEquals(chamadas.some((c) => c.operacao === "insert"), false);
});

Deno.test("gravarEnviadaPorFora: lembrete e aviso ao time que o CRM enviou não viram mensagem", async () => {
  const { admin, chamadas } = bancoDeTeste((c) => ({
    data: c.tabela === "whatsapp_envios_do_crm" && c.filtros.includes("eq:provider_message_id,interno-1")
      ? { provider_message_id: "interno-1" } : undefined,
  }));
  assertEquals(await gravarEnviadaPorFora(admin, enviada(), SEM_ESPERA), "eco de envio automático do CRM");
  assertEquals(chamadas.some((c) => c.tabela === "conversation_messages"), false);
});

Deno.test("gravarEnviadaPorFora: reentrega do mesmo aviso não duplica nem mexe na prévia", async () => {
  const { admin, chamadas } = bancoDeTeste((c) => (
    c.operacao === "insert" ? { error: { message: "duplicate key", code: "23505" } } : {}
  ));
  assertEquals(await gravarEnviadaPorFora(admin, enviada(), SEM_ESPERA), "eco de mensagem já gravada");
  assertEquals(chamadas.some((c) => c.tabela === "conversations"), false);
});

Deno.test("gravarEnviadaPorFora: mídia só é baixada quando a mensagem vai mesmo entrar; do painel sai sem rótulo", async () => {
  let baixou = 0;
  const audio = enviada({
    origem: null, conteudo: { tipo: "audio", texto: "", previa: "🎤 Áudio" },
    guardarMidia: () => { baixou++; return Promise.resolve("org-1/conv-1/audio.ogg"); },
  });
  const eco = bancoDeTeste((c) => ({
    data: porId(c) ? [{ id: "m1", content: null, type: "audio", provider_message_id: "wamid.1" }] : undefined,
  }));
  await gravarEnviadaPorFora(eco.admin, audio, SEM_ESPERA);
  assertEquals(baixou, 0);

  const nova = bancoDeTeste(() => ({}));
  assertEquals(await gravarEnviadaPorFora(nova.admin, audio, SEM_ESPERA), "mensagem enviada por fora gravada");
  const gravada = nova.chamadas.find((c) => c.operacao === "insert")!.dados!;
  assertEquals([baixou, gravada.media_url, gravada.origem, gravada.content], [1, "org-1/conv-1/audio.ogg", null, null]);
});
