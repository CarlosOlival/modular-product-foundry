import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { decidirAppUrl } from "../_shared/appUrl.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    // Sem sessão válida não há nada a checar: responder 200 com estado
    // indeterminado evita erro de runtime no cliente (tela branca) durante
    // boot com token expirado.
    if (!authHeader) {
      return new Response(JSON.stringify({ active: true, unauthenticated: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const token = authHeader.replace("Bearer ", "");

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Grava a URL deste projeto no Vault para os agendamentos (migration
    // 20260915100000). Vem do ambiente da function, nunca do navegador, e é o
    // que faz um remix passar a chamar as próprias functions no primeiro login.
    const { error: urlErr } = await admin.rpc("registrar_url_do_projeto", {
      p_url: Deno.env.get("SUPABASE_URL")!,
    });
    if (urlErr) console.error(`[check-user-active] URL do projeto não registrada: ${urlErr.message}`);

    const { data: userData, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ active: true, unauthenticated: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userId = userData.user.id;

    // Check admin role first — admins are never blocked.
    const { data: roleRow } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();

    if (roleRow) {
      // Primeiro acesso de admin depois do remix: registra o endereço publicado
      // (só se ainda vazio; APP_URL no ambiente vence). Visitante e membro não gravam.
      await registrarAppUrlDoAdmin(admin, req.headers.get("origin"));
      return new Response(JSON.stringify({ active: true, approved: true, role: "admin" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: profile } = await admin
      .from("profiles")
      .select("is_active, is_approved")
      .eq("id", userId)
      .maybeSingle();

    // If profile doesn't exist yet (race after signup), treat as approved-pending
    // and let the client retry, do NOT force signout.
    if (!profile) {
      return new Response(JSON.stringify({ active: true, approved: true, pending: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const active = !!profile.is_active;
    const approved = !!profile.is_approved;

    // Only force-signout when user is explicitly deactivated.
    if (!active) {
      try { await admin.auth.admin.signOut(userId); } catch (_) { /* ignore */ }
    }

    return new Response(JSON.stringify({ active, approved }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: "Server error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

type ClienteRpc = {
  rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

async function registrarAppUrlDoAdmin(admin: ClienteRpc, origem: string | null) {
  try {
    const { data: atual } = await admin.rpc("app_url");
    const gravar = decidirAppUrl({
      doAmbiente: Deno.env.get("APP_URL"),
      origem,
      ehAdmin: true,
      atual: typeof atual === "string" && atual ? atual : null,
    });
    if (!gravar) return;
    const { error } = await admin.rpc("registrar_app_url", { p_url: gravar });
    if (error) console.error(`[check-user-active] app_url: ${error.message}`);
  } catch (e) {
    console.error(`[check-user-active] app_url: ${e instanceof Error ? e.message : String(e)}`);
  }
}
