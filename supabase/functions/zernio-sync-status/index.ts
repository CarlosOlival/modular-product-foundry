// Confere no Zernio se cada conta de canal continua conectada e avisa o admin
// quando uma cai (relato 3 da revisão de lançamento, P1-5).
//
// POR QUE ISSO EXISTE: o estado da conta Zernio no CRM era gravado uma vez ao
// salvar a configuração e nunca mais mudava. Quando a sessão do WhatsApp caía
// no Zernio, o painel seguia "Conectada" e a IA só "parava de responder".
//
// Quem chama: o cron a cada 15 min (x-cron-secret) ou outra function
// (service role), nos dois casos para todas as organizações; ou um
// administrador aprovado pelo botão "Testar agora", só para a própria.
// O webhook account.connected/account.disconnected (zernio-webhook) atualiza
// na hora; esta rotina é a rede de segurança para evento perdido.
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { garantirContaZernio, ZERNIO_API } from "../_shared/canal.ts";
import { avisoDeQueda, decidirEstadoZernio, deveAvisarQueda, type ContaZernioApi } from "../_shared/saudeCanal.ts";
import { chamadaInterna, cronAutorizado } from "../_shared/seguranca.ts";
import { usuarioAprovado } from "../_shared/usuario.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

type Admin = SupabaseClient;

interface ConfigZernio {
  org_id: string;
  api_key: string;
  profile_id: string;
}

interface Resumo {
  org_id: string;
  conferidas: number;
  desconectadas: number;
  avisos: number;
  erro?: string;
}

/** Uma organização: lista as contas no Zernio e grava o estado de cada uma. */
async function sincronizarOrg(admin: Admin, config: ConfigZernio): Promise<Resumo> {
  const resumo: Resumo = { org_id: config.org_id, conferidas: 0, desconectadas: 0, avisos: 0 };
  const url = new URL(`${ZERNIO_API}/accounts`);
  url.searchParams.set("profileId", config.profile_id);

  let resp: Response;
  try {
    resp = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${config.api_key}` },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (e) {
    // Zernio fora do ar não é conta caída: não mexe no estado, só registra.
    resumo.erro = `Zernio não respondeu: ${e instanceof Error ? e.message : String(e)}`;
    return resumo;
  }
  if (resp.status === 401 || resp.status === 403) {
    resumo.erro = "O Zernio recusou a API Key.";
    return resumo;
  }
  if (!resp.ok) {
    resumo.erro = `Zernio respondeu ${resp.status}.`;
    return resumo;
  }
  const corpo = await resp.json().catch(() => ({}));
  const contas = (corpo.accounts ?? []) as ContaZernioApi[];
  const agora = new Date().toISOString();
  const vistas = new Set<string>();

  for (const conta of contas) {
    if (!conta._id || !conta.platform) continue;
    const rotulo = conta.displayName || conta.username || null;
    const contaId = await garantirContaZernio(admin, config.org_id, conta._id, conta.platform, rotulo);
    if (!contaId) continue;
    vistas.add(conta._id);

    const { data: atual } = await admin
      .from("channel_accounts")
      .select("provider_status, label, is_active")
      .eq("id", contaId)
      .maybeSingle();
    const novo = decidirEstadoZernio(conta);
    resumo.conferidas++;
    if (novo.status === "desconectada") resumo.desconectadas++;

    const { error } = await admin
      .from("channel_accounts")
      .update({ provider_status: novo.status, provider_status_detail: novo.detalhe, provider_checked_at: agora })
      .eq("id", contaId);
    if (error) {
      console.error(`[zernio-sync-status] conta ${contaId}: ${error.message}`);
      continue;
    }

    // Conta desligada pelo admin no CRM não gera aviso: ele já sabe que ela não atende.
    if (atual?.is_active !== false && deveAvisarQueda(atual?.provider_status as string | null, novo.status)) {
      const aviso = avisoDeQueda(conta.platform, (atual?.label as string | null)?.trim() || rotulo);
      const { error: erroAviso } = await admin.rpc("notify_org_admins", {
        p_org: config.org_id,
        p_event_type: "canal_desconectado",
        p_title: aviso.title,
        p_body: aviso.body,
        p_entity_type: "channel_account",
        p_entity_id: contaId,
      });
      if (erroAviso) console.error(`[zernio-sync-status] aviso da conta ${contaId}: ${erroAviso.message}`);
      else resumo.avisos++;
    }
  }
  // Conta que sumiu da listagem (removida no Zernio) também está fora.
  // Só quando a listagem veio completa: erro de rede não derruba ninguém.
  const { data: locais } = await admin
    .from("channel_accounts")
    .select("id, zernio_account_id, label, provider_status, is_active")
    .eq("org_id", config.org_id)
    .eq("provider", "zernio")
    // Canal de demonstração não existe no Zernio: não pode virar "desconectado".
    .eq("is_demo", false);
  for (const local of locais ?? []) {
    const zid = local.zernio_account_id as string | null;
    if (!zid || vistas.has(zid)) continue;
    resumo.conferidas++;
    resumo.desconectadas++;
    const { error } = await admin
      .from("channel_accounts")
      .update({ provider_status: "desconectada", provider_status_detail: "A conta não aparece mais no Zernio.", provider_checked_at: agora })
      .eq("id", local.id);
    if (error) {
      console.error(`[zernio-sync-status] conta ${local.id}: ${error.message}`);
      continue;
    }
    if (local.is_active !== false && deveAvisarQueda(local.provider_status as string | null, "desconectada")) {
      const aviso = avisoDeQueda(null, (local.label as string | null)?.trim() || null);
      const { error: erroAviso } = await admin.rpc("notify_org_admins", {
        p_org: config.org_id, p_event_type: "canal_desconectado", p_title: aviso.title, p_body: aviso.body,
        p_entity_type: "channel_account", p_entity_id: local.id,
      });
      if (erroAviso) console.error(`[zernio-sync-status] aviso da conta ${local.id}: ${erroAviso.message}`);
      else resumo.avisos++;
    }
  }
  return resumo;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    let somenteOrg: string | null = null;
    if (!chamadaInterna(req) && !(await cronAutorizado(req, admin))) {
      const acesso = await usuarioAprovado(req, admin, { exigirAdmin: true });
      if (!acesso.ok) return json({ error: acesso.erro }, acesso.status);
      somenteOrg = acesso.orgId;
    }

    let consulta = admin.from("zernio_configs").select("org_id, api_key, profile_id");
    if (somenteOrg) consulta = consulta.eq("org_id", somenteOrg);
    const { data: configs, error } = await consulta;
    if (error) return json({ error: `Não deu para listar as configurações: ${error.message}` }, 500);

    const resumos: Resumo[] = [];
    for (const config of (configs ?? []) as ConfigZernio[]) {
      if (!config.api_key || !config.profile_id) continue;
      resumos.push(await sincronizarOrg(admin, config));
    }
    if (somenteOrg && resumos.length === 0) {
      return json({ error: "Zernio não configurado para esta organização." }, 400);
    }
    // Quem chamou pela tela recebe o erro do Zernio como erro, para a tela mostrar.
    if (somenteOrg && resumos[0]?.erro) return json({ error: resumos[0].erro, ...resumos[0] }, 502);
    return json({ ok: true, organizacoes: resumos.length, resumos });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Erro inesperado" }, 500);
  }
});
