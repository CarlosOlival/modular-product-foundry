import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { quemConfirmarNoPrimeiroAcesso } from "../_shared/primeiroAcesso.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// Chamada pelo cadastro quando o signUp volta sem sessão (confirmação de e-mail
// ligada no projeto). Confirma só a primeira conta da instalação; a regra está
// em _shared/primeiroAcesso.ts.
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { email } = await req.json().catch(() => ({}));
    if (!email || typeof email !== "string") return json({ confirmado: false, erro: "Email inválido." }, 400);

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Duas por página bastam: com mais de uma conta, a regra já recusa.
    const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 2 });
    if (error) throw error;

    const id = quemConfirmarNoPrimeiroAcesso(data.users, email);
    if (!id) return json({ confirmado: false });

    const { error: upErr } = await admin.auth.admin.updateUserById(id, { email_confirm: true });
    if (upErr) throw upErr;
    return json({ confirmado: true });
  } catch (e) {
    console.error("[confirmar-primeiro-acesso]", e);
    return json({ confirmado: false, erro: "Falha ao liberar o primeiro acesso." }, 500);
  }
});
