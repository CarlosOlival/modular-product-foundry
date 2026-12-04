import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { decidirAppUrl } from "../_shared/appUrl.ts";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) {
      return json({ ok: false, message: "Missing service env vars" });
    }

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // 0. Infra que o remix não copia: crons, segredo interno, realtime e
    //    biblioteca de modelos (migration 20260915120000). A URL vem do
    //    ambiente, nunca do navegador. Idempotente: no projeto pronto não cria nada.
    const infra = await admin.rpc("garantir_infra_do_projeto", { p_url: url });
    if (infra.error) {
      console.error(`[ensure-auth-trigger] infra do projeto: ${infra.error.message}`);
      return json({ ok: false, message: `RPC garantir_infra_do_projeto failed: ${infra.error.message}` });
    }
    const criado = ((infra.data ?? {}) as { criado?: string[] }).criado ?? [];

    // Endereço do app (links das notificações e iframe do formulário embutido).
    // Esta function é pública, então o Origin do pedido NÃO vale: qualquer um
    // mandaria o próprio. Aqui só entra a variável APP_URL; o primeiro acesso de
    // admin registra pelo check-user-active (_shared/appUrl.ts).
    const doAmbiente = Deno.env.get("APP_URL");
    if (doAmbiente) {
      const { data: atual } = await admin.rpc("app_url");
      const gravar = decidirAppUrl({ doAmbiente, ehAdmin: false, atual: typeof atual === "string" ? atual : null });
      if (gravar) {
        const reg = await admin.rpc("registrar_app_url", { p_url: gravar });
        if (reg.error) console.error(`[ensure-auth-trigger] app_url: ${reg.error.message}`);
      }
    }
    if (criado.length) console.log(`[ensure-auth-trigger] infra recriada: ${criado.join(", ")}`);

    // 1. Ensure trigger exists; create if missing
    const triggerResult = await admin.rpc("ensure_auth_trigger");
    if (triggerResult.error) {
      return json({
        ok: false,
        message: `RPC ensure_auth_trigger failed: ${triggerResult.error.message}`,
      });
    }
    const triggerData = (triggerResult.data ?? {}) as {
      ok?: boolean;
      created?: boolean;
      message?: string;
    };

    // 2. Inspect handle_new_user body to detect outdated versions
    const { data: defText, error: defErr } = await admin.rpc(
      "get_handle_new_user_def",
    );
    const def = (defText ?? "") as string;
    const insertsRole = def.includes("public.user_roles");
    const assignsAdmin = def.includes("'admin'::app_role");
    const assignsMember = def.includes("'member'::app_role");
    // Versão legada usava o role 'agent'; considere desatualizada se ainda aparecer.
    const usesLegacyAgent = def.includes("'agent'::app_role");

    // Sem contagem de perfis e admins na resposta: esta function é pública, e
    // o número de contas da instalação não é informação de visitante.
    const ok =
      !!triggerData.ok &&
      !defErr &&
      insertsRole &&
      assignsAdmin &&
      assignsMember &&
      !usesLegacyAgent;

    return json({
      ok,
      infra: { criado },
      trigger: {
        exists: !triggerData.created || triggerData.created,
        recreated: !!triggerData.created,
        name: "on_auth_user_created",
      },
      function: {
        exists: !defErr && def.length > 0,
        insertsRole,
        assignsAdmin,
        assignsMember,
        usesLegacyAgent,
      },
      message: ok
        ? "Auth bootstrap pronto para remix."
        : "Versão desatualizada de handle_new_user detectada — rode a migration mais recente.",
    });
  } catch (err) {
    return json({
      ok: false,
      message: `Auth trigger check failed: ${(err as Error).message}`,
    });
  }
});
