// Templates de mensagem do WhatsApp — listar e criar, nos dois provedores oficiais.
//
// A Meta não permite mensagem livre para abrir conversa de negócio: campanhas e
// reengajamento fora da janela de 24h só saem por template aprovado. Esta função
// centraliza isso para que o CRM não dependa do Business Manager.
//
//   action=list   → devolve os templates da conta, já normalizados
//   action=create → submete um template novo para aprovação
//
// Provedor vem de messaging_config.provider:
//   meta_official → Graph API, em /{business_account_id}/message_templates
//   zernio        → API do Zernio, em /v1/whatsapp/templates (precisa do accountId)
//
// Evolution não tem template (é API não-oficial) e é recusada explicitamente.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { usuarioAprovado } from "../_shared/usuario.ts";
import {
  acessoAosTemplates, componenteDeBotoes, contarParametros, lerBotoes, listarTemplates, MAX_CORPO_DO_TEMPLATE,
  MAX_RODAPE_DO_TEMPLATE, validarBotoes,
} from "../_shared/templateWhatsapp.ts";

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
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Conta pendente ou desativada não usa a function (RLS não vale aqui: service role).
    const sessao = await usuarioAprovado(req, admin);
    if (!sessao.ok) return json({ error: sessao.erro }, sessao.status);
    const user = { id: sessao.userId };

    const { data: profile } = await admin
      .from("profiles").select("org_id").eq("id", user.id).maybeSingle();
    const orgId = profile?.org_id as string | undefined;
    if (!orgId) return json({ error: "Usuário sem organização" }, 403);

    const payload = await req.json().catch(() => ({}));
    const action = String(payload.action ?? "list");

    // Com vários números, o provedor oficial é o de uma conta ativa (Meta antes
    // do Zernio). messaging_config.provider só vale para quem ainda não tem conta.
    const [{ data: contas }, { data: messaging }] = await Promise.all([
      admin.from("channel_accounts").select("provider").eq("org_id", orgId).eq("is_active", true).eq("is_demo", false)
        .in("provider", ["meta_official", "zernio"]),
      admin.from("messaging_config").select("provider").eq("org_id", orgId).maybeSingle(),
    ]);
    const oficiais = new Set(((contas ?? []) as { provider: string }[]).map((c) => c.provider));
    const provider = oficiais.has("meta_official") ? "meta_official"
      : oficiais.has("zernio") ? "zernio"
      : (messaging?.provider as string | undefined);

    if (provider === "evolution") {
      return json({
        error: "A Evolution API não usa templates. Templates existem apenas na API Oficial (Meta) e no Zernio.",
      }, 400);
    }
    if (provider !== "meta_official" && provider !== "zernio") {
      return json({ error: "Configure um provedor oficial (Meta ou Zernio) para usar templates." }, 400);
    }

    const acesso = await acessoAosTemplates(admin, orgId, provider);
    if ("erro" in acesso) return json({ error: acesso.erro }, 400);
    const { createUrl, headers, extraCreateFields, componentCase } = acesso;

    // ---- list ----
    if (action === "list") {
      const lista = await listarTemplates(acesso);
      if ("erro" in lista) return json({ error: lista.erro }, 400);
      return json({ provider, templates: lista.templates });
    }

    // ---- create ----
    if (action === "create") {
      // Submeter template à Meta ou ao Zernio é configuração da conta: só administrador.
      if (!sessao.ehAdmin) return json({ error: "Apenas administradores criam templates." }, 403);
      const name = String(payload.name ?? "").trim();
      const category = String(payload.category ?? "UTILITY").toUpperCase();
      const language = String(payload.language ?? "").trim();
      const bodyText = String(payload.body_text ?? "").trim();
      const footerText = String(payload.footer_text ?? "").trim();
      const exampleParams = Array.isArray(payload.example_params)
        ? (payload.example_params as unknown[]).map((v) => String(v))
        : [];

      if (!/^[a-z][a-z0-9_]*$/.test(name)) {
        return json({
          error: "Nome inválido. Use apenas minúsculas, números e underscore, começando por letra.",
        }, 400);
      }
      if (!language) return json({ error: "Informe o idioma do template (ex.: pt_BR)." }, 400);
      if (!bodyText) return json({ error: "Informe o corpo do template." }, 400);
      if (bodyText.length > MAX_CORPO_DO_TEMPLATE) {
        return json({ error: `O corpo pode ter até ${MAX_CORPO_DO_TEMPLATE} caracteres.` }, 400);
      }
      if (footerText.length > MAX_RODAPE_DO_TEMPLATE) {
        return json({ error: `O rodapé pode ter até ${MAX_RODAPE_DO_TEMPLATE} caracteres.` }, 400);
      }
      if (!["AUTHENTICATION", "MARKETING", "UTILITY"].includes(category)) {
        return json({ error: "Categoria inválida." }, 400);
      }

      // A Meta exige valores de exemplo para cada placeholder posicional do corpo.
      const expected = contarParametros(bodyText);
      if (expected !== exampleParams.length) {
        return json({
          error: `O corpo tem ${expected} variável(is), mas foram enviados ${exampleParams.length} valor(es) de exemplo.`,
        }, 400);
      }

      const lidos = lerBotoes(payload.buttons);
      if ("erro" in lidos) return json({ error: lidos.erro }, 400);
      const botoes = lidos.botoes;
      const erroDosBotoes = validarBotoes(botoes);
      if (erroDosBotoes) return json({ error: erroDosBotoes }, 400);
      // Template de autenticação só aceita o botão de código, que a Meta monta sozinha.
      if (category === "AUTHENTICATION" && botoes.length > 0) {
        return json({ error: "Template de autenticação não aceita estes botões. Use Utilidade ou Marketing." }, 400);
      }

      const t = (s: string) => (componentCase === "upper" ? s.toUpperCase() : s.toLowerCase());
      const components: Record<string, unknown>[] = [
        {
          type: t("body"),
          text: bodyText,
          ...(expected > 0 ? { example: { body_text: [exampleParams] } } : {}),
        },
      ];
      if (footerText) components.push({ type: t("footer"), text: footerText });
      const componenteBotoes = componenteDeBotoes(botoes, componentCase);
      if (componenteBotoes) components.push(componenteBotoes);

      const resp = await fetch(createUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({ ...extraCreateFields, name, category, language, components }),
      });

      const result = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        const detail = result?.error?.error_user_msg
          ?? result?.error?.message
          ?? result?.error
          ?? JSON.stringify(result).slice(0, 200);
        return json({ error: `Provedor recusou o template: ${detail}` }, 400);
      }

      // Meta devolve o objeto na raiz; Zernio, dentro de `template`.
      const created = (result.template ?? result) as Record<string, unknown>;
      return json({
        ok: true,
        provider,
        template: {
          id: created.id ?? null,
          name: created.name ?? name,
          // Template de biblioteca já nasce aprovado; customizado entra em revisão.
          status: String(created.status ?? "PENDING").toUpperCase(),
          category: String(created.category ?? category).toUpperCase(),
          language: String(created.language ?? language),
        },
        // A tela confere: function antiga criaria o template sem os botões e sem avisar.
        buttons_count: botoes.length,
      });
    }

    return json({ error: `Ação desconhecida: ${action}` }, 400);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Erro inesperado" }, 500);
  }
});
