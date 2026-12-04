import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { usuarioAprovado } from "../_shared/usuario.ts";
import { destinoValido, SERVICOS_DE_WEBSOCKET } from "../_shared/urlPublica.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );
    // Toda chave vale para a organização inteira (Resend, ElevenLabs, IA...):
    // só administrador aprovado e ativo cadastra ou troca. Antes, uma conta
    // recém-criada e ainda pendente trocava a chave do Resend do cliente.
    const acesso = await usuarioAprovado(req, admin, { exigirAdmin: true });
    if (!acesso.ok) return new Response(JSON.stringify({ error: acesso.erro }), {
      status: acesso.status, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
    const user = { id: acesso.userId };

    const { service_name, api_key, label } = await req.json();
    if (!service_name || !api_key || typeof service_name !== "string" || typeof api_key !== "string") {
      return new Response(JSON.stringify({ error: "Parâmetros inválidos" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Serviço terminado em _url é um destino que o servidor vai chamar com a chave
    // da organização: só https (ou wss, para o LiveKit) em host público (ver _shared/urlPublica.ts).
    if (service_name.endsWith("_url") && !destinoValido(service_name, api_key)) {
      const esquema = SERVICOS_DE_WEBSOCKET.includes(service_name) ? "wss" : "https";
      return new Response(JSON.stringify({ error: `Informe uma URL ${esquema} pública (sem IP, localhost ou rede interna).` }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const secretName = `${service_name}_${user.id}`;

    // A chave vale para a organização inteira (ex.: ElevenLabs usado pelos
    // webhooks e pela ai-reply), não só para quem a cadastrou.
    const { data: perfil } = await admin
      .from("profiles")
      .select("org_id")
      .eq("id", user.id)
      .maybeSingle();

    // `public.create_secret` é idempotente: se já existe um segredo com esse
    // nome, ele atualiza o valor e devolve o MESMO id. Por isso não há ramo de
    // update aqui — um único caminho cobre cadastro e troca de chave.
    const { data: secretId, error: secretErr } = await admin.rpc("create_secret", {
      new_secret: api_key,
      new_name: secretName,
      new_description: label ?? service_name,
    });

    if (secretErr || !secretId) {
      return new Response(
        JSON.stringify({ error: "Falha ao salvar no Vault", details: secretErr?.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const vaultSecretId = secretId as unknown as string;

    await admin.from("api_keys_registry").upsert({
      user_id: user.id,
      org_id: perfil?.org_id ?? null,
      service_name,
      vault_secret_id: vaultSecretId,
      label: label ?? null,
      is_active: true,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id,service_name" });

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Erro" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
