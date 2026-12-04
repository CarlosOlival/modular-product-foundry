// Grava as credenciais do Zernio pela function, não pela tabela (revisão de
// lançamento, P1-3): a tela manda api_key e profile_id para cá, o servidor
// grava a linha (o gatilho espelha a chave no Vault) e a chave nunca mais
// volta ao navegador. Evolution e Meta já entram por evolution-connect e
// meta-verify; este é o caminho que faltava.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { usuarioAprovado } from "../_shared/usuario.ts";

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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // Conectar canal é configuração da empresa: só administrador aprovado.
    const acesso = await usuarioAprovado(req, admin, { exigirAdmin: true });
    if (!acesso.ok) return json({ error: acesso.erro }, acesso.status);

    const body = await req.json().catch(() => ({}));
    const provider = String(body.provider ?? "");
    if (provider !== "zernio") return json({ error: "Provedor desconhecido. Evolution e Meta entram por evolution-connect e meta-verify." }, 400);

    const apiKey = typeof body.api_key === "string" ? body.api_key.trim() : "";
    const profileId = typeof body.profile_id === "string" ? body.profile_id.trim() : "";
    if (!apiKey || !profileId) return json({ error: "Informe api_key e profile_id." }, 400);
    if (apiKey.length > 512 || profileId.length > 128) return json({ error: "api_key ou profile_id grandes demais." }, 400);

    const { error } = await admin
      .from("zernio_configs")
      .upsert(
        { org_id: acesso.orgId, api_key: apiKey, profile_id: profileId, status: "active", updated_at: new Date().toISOString() },
        { onConflict: "org_id" },
      );
    if (error) {
      console.error(`[save-channel-credentials] zernio org ${acesso.orgId}: ${error.message}`);
      return json({ error: "Não deu para salvar a configuração do Zernio. Tente de novo." }, 500);
    }
    return json({ ok: true });
  } catch (err) {
    console.error(`[save-channel-credentials] ${err instanceof Error ? err.message : String(err)}`);
    return json({ error: "Erro inesperado ao salvar as credenciais." }, 500);
  }
});
