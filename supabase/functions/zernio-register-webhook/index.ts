// Cadastra (ou atualiza) no Zernio o webhook que traz as mensagens para o CRM.
//
// POR QUE ISSO EXISTE: a tela do Zernio salvava api_key + profile_id, mas nunca
// mostrava nem registrava a URL do zernio-webhook. Sem ela o Zernio não avisa o
// CRM de nada: os canais apareciam conectados e nenhuma mensagem chegava.
//
// Fluxo: gera (ou reaproveita) o secret da org, procura um webhook do Zernio que
// já aponte para a nossa URL e atualiza; se não houver, cria. O secret é o que o
// Zernio usa para assinar cada entrega (X-Zernio-Signature, HMAC-SHA256 hex).
// API: https://docs.zernio.com/webhooks
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { garantirContaZernio, ZERNIO_API } from "../_shared/canal.ts";
import type { ContaZernioApi } from "../_shared/saudeCanal.ts";
import { usuarioAprovado } from "../_shared/usuario.ts";
import { NOME_SEGREDO, segredoOuColuna } from "../_shared/cofre.ts";

const EVENTOS_ZERNIO = [
  "message.received",
  "conversation.started",
  "message.delivered",
  "message.read",
  "message.failed",
  // Mensagem enviada por fora do CRM (aplicativo do WhatsApp em número com
  // Coexistence, painel do Zernio): entra na conversa.
  "message.sent",
  // Queda e volta da conta: o CRM muda o estado e avisa o admin na hora (P1-5).
  "account.connected",
  "account.disconnected",
];

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

interface WebhookZernio {
  _id?: string;
  id?: string;
  url?: string;
}

/** A listagem vem como `{ webhooks: [...] }` ou como array direto, conforme a versão. */
function extrairLista(corpo: unknown): WebhookZernio[] {
  if (Array.isArray(corpo)) return corpo as WebhookZernio[];
  const obj = corpo as { webhooks?: unknown; data?: unknown } | null;
  if (Array.isArray(obj?.webhooks)) return obj!.webhooks as WebhookZernio[];
  if (Array.isArray(obj?.data)) return obj!.data as WebhookZernio[];
  return [];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Conta pendente ou desativada não usa a function (RLS não vale aqui: service role).
    const acesso = await usuarioAprovado(req, admin, { exigirAdmin: true });
    if (!acesso.ok) return json({ error: acesso.erro }, acesso.status);
    const user = { id: acesso.userId };

    const { data: profile } = await admin
      .from("profiles").select("org_id").eq("id", user.id).maybeSingle();
    const orgId = profile?.org_id as string | undefined;
    if (!orgId) return json({ error: "Organização não encontrada" }, 400);

    const { data: config } = await admin
      .from("zernio_configs")
      .select("id, api_key, profile_id, webhook_secret")
      .eq("org_id", orgId)
      .maybeSingle();
    if (!config) return json({ error: "Zernio não configurado para esta organização." }, 400);
    // Credenciais pelo Vault; as colunas são reserva até a etapa D (P1-3).
    config.api_key = await segredoOuColuna(admin, NOME_SEGREDO.zernioApiKey(config.id as string), config.api_key as string | null);
    config.webhook_secret = (await segredoOuColuna(admin, NOME_SEGREDO.zernioWebhookSecret(config.id as string), config.webhook_secret as string | null)) || null;

    const secret = (config.webhook_secret as string | null) ||
      crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
    const url = `${Deno.env.get("SUPABASE_URL")}/functions/v1/zernio-webhook`;
    const headers = { "Content-Type": "application/json", Authorization: `Bearer ${config.api_key}` };

    const listResp = await fetch(`${ZERNIO_API}/webhooks/settings`, {
      headers,
      signal: AbortSignal.timeout(10_000),
    });
    if (listResp.status === 401 || listResp.status === 403) {
      return json({ error: "O Zernio recusou a API Key. Confira a chave no painel do Zernio." }, 400);
    }
    if (!listResp.ok) {
      return json({ error: `O Zernio não listou os webhooks (${listResp.status}).` }, 502);
    }
    const existente = extrairLista(await listResp.json().catch(() => null)).find((w) => w.url === url);
    const idExistente = existente?._id ?? existente?.id;

    const corpo = {
      name: "FlowCRM",
      url,
      secret,
      events: EVENTOS_ZERNIO,
      isActive: true,
      ...(idExistente ? { _id: idExistente } : {}),
    };
    const saveResp = await fetch(`${ZERNIO_API}/webhooks/settings`, {
      method: idExistente ? "PUT" : "POST",
      headers,
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(10_000),
    });
    if (!saveResp.ok) {
      const texto = await saveResp.text();
      return json({ error: `O Zernio não aceitou o webhook (${saveResp.status}): ${texto.slice(0, 200)}` }, 502);
    }

    // O secret só é gravado depois que o Zernio aceitou: gravar antes deixaria o
    // CRM exigindo uma assinatura que o Zernio não conhece.
    const { error } = await admin
      .from("zernio_configs")
      .update({ webhook_secret: secret, updated_at: new Date().toISOString() })
      .eq("id", config.id);
    if (error) return json({ error: `Webhook criado, mas o secret não foi salvo: ${error.message}` }, 500);

    // As contas de canal nascem aqui, no servidor, assim que o admin salva
    // (relato 8): antes só existiam quando o admin reabria a tela de canais,
    // e um membro que abria o Atendimento antes disso recebia o pedido de API key.
    let contasCriadas = 0;
    let contasErro: string | null = null;
    const contasResp = await fetch(`${ZERNIO_API}/accounts?profileId=${encodeURIComponent(config.profile_id as string)}`, {
      headers,
      signal: AbortSignal.timeout(10_000),
    }).catch(() => null);
    if (contasResp?.ok) {
      const corpo = await contasResp.json().catch(() => ({}));
      const contas = (corpo.accounts ?? []) as ContaZernioApi[];
      for (const a of contas) {
        if (!a._id || !a.platform) continue;
        const id = await garantirContaZernio(admin, orgId, a._id, a.platform, a.displayName || a.username || null);
        if (id) contasCriadas++;
      }
    } else {
      contasErro = `O Zernio não listou as contas (${contasResp?.status ?? "sem resposta"}). Abra Canais e clique em Atualizar.`;
      console.error(`[zernio-register-webhook] ${contasErro} org ${orgId}`);
    }

    return json({ ok: true, url, atualizado: !!idExistente, contas: contasCriadas, contas_erro: contasErro });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Erro inesperado" }, 500);
  }
});
