import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { type Convite, conviteDoEmail, normalizarEmail } from "../_shared/convite.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// Chamada pelo app quando a pessoa entra e o perfil ainda não está aprovado.
// Aprova só quem confirmou o e-mail e tem convite aberto para ele: o papel e a
// função no CRM vêm do convite, nunca do cliente. Idempotente.
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ aprovado: false, erro: "Sessão ausente." }, 401);

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: quem, error: quemErr } = await admin.auth.getUser(token);
    if (quemErr || !quem.user?.email) return json({ aprovado: false, erro: "Sessão inválida." }, 401);
    const usuario = quem.user;

    // O convite vale para o dono da caixa de entrada, não para quem digitou o e-mail.
    if (!usuario.email_confirmed_at) return json({ aprovado: false, motivo: "email_nao_confirmado" });

    // Já aprovado (inclusive desativado depois): nada a fazer. Sem isso, um
    // convite aberto para o próprio e-mail trocaria o papel de quem já tem acesso.
    const { data: perfil, error: perfilErr } = await admin.from("profiles")
      .select("is_approved").eq("id", usuario.id).maybeSingle();
    if (perfilErr) throw perfilErr;
    if (perfil?.is_approved) return json({ aprovado: true });

    const email = normalizarEmail(usuario.email!);
    const { data: convites, error: cErr } = await admin.from("invites")
      .select("id, email, role, crm_role, expires_at, accepted_at, revoked_at")
      .eq("email", email);
    if (cErr) throw cErr;

    const convite = conviteDoEmail((convites ?? []) as Convite[], email);
    if (!convite) return json({ aprovado: false, motivo: "sem_convite" });

    // Uma empresa por instalação: a do convite é a única que existe.
    const { data: empresa, error: eErr } = await admin.from("organizations")
      .select("id").order("created_at").limit(1).maybeSingle();
    if (eErr) throw eErr;
    if (!empresa) throw new Error("Instalação sem empresa.");

    // Perfil pode não existir num remix sem o trigger de auth.users.
    const nome = (usuario.user_metadata?.full_name as string | undefined) ?? "Usuário";
    const { error: pErr } = await admin.from("profiles").upsert(
      { id: usuario.id, email, full_name: nome },
      { onConflict: "id", ignoreDuplicates: true },
    );
    if (pErr) throw pErr;

    // Reativa quem tinha sido recusado: convidar de novo é a decisão do admin.
    const { error: aErr } = await admin.from("profiles")
      .update({
        is_approved: true, is_active: true, org_id: empresa.id,
        ...(convite.crm_role ? { crm_role: convite.crm_role } : {}),
      })
      .eq("id", usuario.id);
    if (aErr) throw aErr;

    // Grava o papel do convite antes de tirar os outros: nunca fica sem papel.
    const { error: rErr } = await admin.from("user_roles")
      .upsert({ user_id: usuario.id, role: convite.role }, { onConflict: "user_id,role", ignoreDuplicates: true });
    if (rErr) throw rErr;
    const { error: dErr } = await admin.from("user_roles").delete().eq("user_id", usuario.id).neq("role", convite.role);
    if (dErr) throw dErr;

    const { error: uErr } = await admin.from("invites").update({ accepted_at: new Date().toISOString() }).eq("id", convite.id);
    if (uErr) throw uErr;

    return json({ aprovado: true });
  } catch (e) {
    console.error("[aceitar-convite]", e);
    return json({ aprovado: false, erro: "Falha ao aceitar o convite." }, 500);
  }
});
