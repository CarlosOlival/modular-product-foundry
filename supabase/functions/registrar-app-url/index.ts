// Endereço do app (app_url): leitura e troca pelo administrador, em
// Configurações > Geral.
//
// POR QUE ISSO EXISTE: o app_url é a base dos links das notificações e do
// formulário embutido no site do cliente. Ele nasce no primeiro login de
// administrador (check-user-active) ou pela variável APP_URL, e não muda
// sozinho depois. Quando o cliente liga o domínio próprio, o administrador
// precisa de um lugar na tela para trocar, sem mexer em secret da Lovable.
// A RPC registrar_app_url é só do servidor (migration 20261026120000); esta
// function é a porta, e exige administrador aprovado e ativo.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { origemPublica } from "../_shared/appUrl.ts";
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

    const acesso = await usuarioAprovado(req, admin, { exigirAdmin: true });
    if (!acesso.ok) return json({ error: acesso.erro }, acesso.status);

    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "ler");

    if (action === "ler") {
      const { data, error } = await admin.rpc("app_url");
      if (error) {
        console.error(`[registrar-app-url] ler: ${error.message}`);
        return json({ error: "Não deu para ler o endereço. Tente de novo." }, 500);
      }
      return json({ app_url: typeof data === "string" ? data : null, fixo_pelo_ambiente: !!Deno.env.get("APP_URL") });
    }

    if (action === "gravar") {
      // A variável de ambiente vence sempre (ensure-auth-trigger regrava a cada
      // abertura): trocar pela tela seria desfeito, então a tela avisa e recusa.
      if (Deno.env.get("APP_URL")) {
        return json({ error: "O endereço está fixado pela variável APP_URL do projeto. Troque lá." }, 409);
      }
      const url = origemPublica(typeof body.app_url === "string" ? body.app_url : null);
      if (!url) {
        return json({ error: "Informe o endereço publicado com https://, sem prévia da Lovable e sem localhost." }, 400);
      }
      const { error } = await admin.rpc("registrar_app_url", { p_url: url });
      if (error) {
        console.error(`[registrar-app-url] gravar: ${error.message}`);
        return json({ error: "Não deu para gravar o endereço. Tente de novo." }, 500);
      }
      // A RPC descarta em silêncio o que ela considera endereço local: reler
      // garante que a tela só diz "gravado" quando o valor está lá.
      const { data: gravado } = await admin.rpc("app_url");
      if (gravado !== url) {
        return json({ error: "O banco recusou esse endereço. Use o endereço publicado do app, com https://." }, 422);
      }
      return json({ ok: true, app_url: url });
    }

    return json({ error: `Ação desconhecida: ${action}` }, 400);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Erro inesperado" }, 500);
  }
});
