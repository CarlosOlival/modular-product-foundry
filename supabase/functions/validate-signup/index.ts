import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { type Convite, conviteDoEmail, normalizarEmail } from "../_shared/convite.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// Depois do primeiro usuário (que vira admin), o cadastro só aceita e-mail com
// convite aberto. A aprovação de verdade acontece em aceitar-convite, depois da
// confirmação do e-mail: esta checagem é para a pessoa saber na hora.
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { email } = await req.json().catch(() => ({}));
    if (!email || typeof email !== "string") return json({ allowed: false, message: "Email inválido." }, 400);

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { count, error: pErr } = await supabase.from("profiles").select("id", { count: "exact", head: true });
    if (pErr) throw pErr;
    if (!count) return json({ allowed: true });

    const alvo = normalizarEmail(email);
    const { data: convites, error: cErr } = await supabase.from("invites")
      .select("id, email, role, crm_role, expires_at, accepted_at, revoked_at")
      .eq("email", alvo);
    if (cErr) throw cErr;

    if (!conviteDoEmail((convites ?? []) as Convite[], alvo)) {
      return json({
        allowed: false,
        message: "O cadastro é só por convite. Peça ao administrador da sua empresa para convidar este e-mail.",
      });
    }
    return json({ allowed: true });
  } catch (e) {
    console.error("[validate-signup]", e);
    return json({ allowed: false, message: "Erro de validação." }, 500);
  }
});
