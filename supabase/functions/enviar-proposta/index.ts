// Gera a proposta no Fecha+ a partir do negócio (conexão Flow CRM → Fecha+).
//
// Quem chama: membro aprovado da organização (botão "Gerar proposta no Fecha+"
// ou a etapa do funil marcada para gerar ao entrar). O CRM manda o negócio, o
// contato, a empresa e o responsável para o `proposal-inbound` do Fecha+, com a
// chave da organização lida do Vault no servidor, e grava a atividade
// "Proposta enviada" com o link público devolvido. O aceite volta pelo
// webhook-inbound (`proposal.accepted`) e a assinatura pelo Assina.ai
// (`envelope.completed`), que já existiam.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { usuarioAprovado } from "../_shared/usuario.ts";
import { UUID_VALIDO } from "../_shared/entradaPessoa.ts";
import {
  chaveDePedido, lerRespostaDoFechaMais, montarPedidoDeProposta, propostaRecente, SERVICO_FECHAMAIS_CHAVE, SERVICO_FECHAMAIS_URL,
  TEMPO_LIMITE_MS, urlDoFechaMaisValida,
} from "../_shared/fechamais.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

/** Só a chave sai do log, nunca o valor: um Fecha+ hostil poderia refletir o header no erro. */
const mascarar = (texto: string, chave: string) => (chave ? texto.replaceAll(chave, "***") : texto);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const acesso = await usuarioAprovado(req, admin);
  if (!acesso.ok) return json({ error: acesso.erro }, acesso.status);

  const corpo = await req.json().catch(() => ({})) as { deal_id?: unknown; origem?: unknown; forcar?: unknown };
  const dealId = typeof corpo.deal_id === "string" && UUID_VALIDO.test(corpo.deal_id) ? corpo.deal_id : null;
  if (!dealId) return json({ error: "Informe deal_id." }, 400);
  const origem = corpo.origem === "etapa" ? "etapa" : "botao";
  const forcar = corpo.forcar === true;

  // Chaves da organização: URL do endpoint e chave do Fecha+, ambas no Vault.
  const [urlRes, chaveRes] = await Promise.all([
    admin.rpc("get_org_api_key", { _org_id: acesso.orgId, _service: SERVICO_FECHAMAIS_URL }),
    admin.rpc("get_org_api_key", { _org_id: acesso.orgId, _service: SERVICO_FECHAMAIS_CHAVE }),
  ]);
  const url = urlDoFechaMaisValida(urlRes.data as string | null);
  const chave = typeof chaveRes.data === "string" ? chaveRes.data.trim() : "";
  if (!url || !chave) {
    return json({ error: "Fecha+ não configurado. Em Configurações > Integrações, preencha a URL do endpoint e a chave do Fecha+." }, 400);
  }

  // Negócio da própria organização, com contato, empresa, responsável e itens.
  const { data: deal, error: erroDeal } = await admin
    .from("deals")
    .select("id, org_id, title, value, currency, status, stage_id, contact_id, company_id, owner_id, custom_fields, contact:contacts(first_name, last_name, email, whatsapp_phone, phone), company:companies(name)")
    .eq("id", dealId).eq("org_id", acesso.orgId).maybeSingle();
  if (erroDeal) {
    console.error(`[enviar-proposta] leitura do negócio ${dealId}: ${erroDeal.message}`);
    return json({ error: "Não deu para ler o negócio. Tente de novo." }, 500);
  }
  if (!deal) return json({ error: "Negócio não encontrado." }, 404);
  if (deal.status !== "open") return json({ error: "Proposta só para negócio aberto." }, 409);

  // Dois cliques ou duas mudanças de etapa em seguida não criam duas propostas:
  // pedido recente devolve o mesmo link (o botão passa forcar para gerar outra).
  const extras = (deal.custom_fields && typeof deal.custom_fields === "object" && !Array.isArray(deal.custom_fields) ? deal.custom_fields : {}) as Record<string, unknown>;
  const recente = propostaRecente(extras, Date.now());
  if (recente && !forcar) return json({ ok: true, reutilizada: true, ...recente, activity_id: null });

  const [{ data: itens }, { data: dono }] = await Promise.all([
    admin.from("deal_products").select("quantity, unit_price, billing, product:products(name, billing)").eq("deal_id", dealId),
    deal.owner_id ? admin.from("profiles").select("full_name, email").eq("id", deal.owner_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  type Contato = { first_name: string; last_name: string | null; email: string | null; whatsapp_phone: string | null; phone: string | null };
  type Empresa = { name: string };
  const pedido = montarPedidoDeProposta({
    id: chaveDePedido(deal.id, (deal.stage_id as string | null) ?? null),
    deal: { id: deal.id, title: deal.title, value: Number(deal.value), currency: deal.currency },
    itens: (itens ?? []) as unknown as Parameters<typeof montarPedidoDeProposta>[0]["itens"],
    contato: (deal.contact as unknown as Contato | null) ?? null,
    empresa: (deal.company as unknown as Empresa | null) ?? null,
    dono: dono ?? null,
  });

  // Chamada ao Fecha+. A chave vai só no header; nada dela volta na resposta.
  let resposta: Response;
  try {
    resposta = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${chave}`, "Idempotency-Key": pedido.id },
      body: JSON.stringify(pedido),
      // Sem seguir redirecionamento: um 307 levaria o POST para outro destino.
      redirect: "error",
      signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
    });
  } catch (e) {
    // O motivo fica no log; para o navegador vai uma frase só, sem servir de sonda da rede.
    console.error(`[enviar-proposta] falha ao chamar o Fecha+: ${mascarar(e instanceof Error ? e.message : String(e), chave)}`);
    return json({ error: "Proposta não enviada: o Fecha+ não respondeu. Confira a URL em Configurações > Integrações e tente de novo." }, 502);
  }
  const texto = await resposta.text();
  if (!resposta.ok) {
    console.error(`[enviar-proposta] Fecha+ respondeu ${resposta.status}: ${mascarar(texto.slice(0, 300), chave)}`);
    const dica = resposta.status === 401 || resposta.status === 403 ? "A chave do Fecha+ foi recusada." : "O Fecha+ recusou o pedido.";
    return json({ error: `Proposta não enviada. ${dica}` }, 502);
  }
  let corpoResposta: unknown = null;
  try { corpoResposta = JSON.parse(texto); } catch { /* tratado abaixo */ }
  const lida = lerRespostaDoFechaMais(corpoResposta);
  if (!lida) return json({ error: "O Fecha+ respondeu sem o link público da proposta (public_url)." }, 502);

  // Registro no CRM: atividade na linha do tempo e o link no negócio.
  const agora = new Date().toISOString();
  const { data: atividade, error: erroAtividade } = await admin.from("activities").insert({
    org_id: acesso.orgId,
    type: "note",
    title: "Proposta enviada",
    body: `Proposta criada no Fecha+${origem === "etapa" ? " ao entrar na etapa" : ""}. Link: ${lida.publicUrl}`,
    deal_id: deal.id,
    contact_id: deal.contact_id,
    user_id: acesso.userId,
    completed_at: agora,
  }).select("id").single();
  if (erroAtividade) console.error(`[enviar-proposta] atividade não gravada: ${erroAtividade.message}`);

  const { error: erroDeal2 } = await admin.from("deals").update({
    custom_fields: { ...extras, proposta_fechamais: { proposal_id: lida.proposalId, public_url: lida.publicUrl, enviada_em: agora } },
    updated_at: agora,
  }).eq("id", deal.id);
  if (erroDeal2) console.error(`[enviar-proposta] link não gravado no negócio: ${erroDeal2.message}`);

  return json({
    ok: true, public_url: lida.publicUrl, proposal_id: lida.proposalId, activity_id: atividade?.id ?? null,
    registrado: !erroAtividade && !erroDeal2,
  });
});
