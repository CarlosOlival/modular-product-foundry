// Envia uma mensagem de texto pela WhatsApp Cloud API (Meta) e registra em
// conversation_messages. Estrutura idêntica à evolution-send-message, trocando o
// transporte pela Graph API.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { usuarioAprovado } from "../_shared/usuario.ts";
import { gravarMensagemDoCrm } from "../_shared/envioDoCrm.ts";
import { registrarEnvioSimulado } from "../_shared/demo.ts";
import { contaDaConversa } from "../_shared/canal.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const GRAPH_VERSION = "v21.0";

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
    const acesso = await usuarioAprovado(req, admin);
    if (!acesso.ok) return json({ error: acesso.erro }, acesso.status);
    const user = { id: acesso.userId };

    const { conversation_id, content } = await req.json().catch(() => ({}));
    if (!conversation_id || !content) {
      return json({ error: "Informe conversation_id e content." }, 400);
    }

    const { data: conversation } = await admin
      .from("conversations")
      .select("id, org_id, phone_number, provider, channel, channel_account_id, is_demo")
      .eq("id", conversation_id)
      .maybeSingle();
    if (!conversation) return json({ error: "Conversa não encontrada" }, 404);

    const { data: profile } = await admin
      .from("profiles")
      .select("org_id")
      .eq("id", user.id)
      .maybeSingle();
    if (profile?.org_id !== conversation.org_id) return json({ error: "Sem acesso a esta conversa" }, 403);

    // Conversa de demonstração: registra como enviada e para aqui (o número é
    // fictício e a Graph API entregaria para quem quer que ele pertença).
    if (conversation.is_demo) {
      const id = await registrarEnvioSimulado(admin, {
        conversationId: conversation_id,
        orgId: conversation.org_id as string,
        content,
        sentBy: user.id,
      });
      return json({ ok: true, simulated: true, provider_message_id: id });
    }

    // A resposta sai pelo número em que a conversa entrou.
    const conta = await contaDaConversa(admin, { ...conversation, provider: "meta_official" });
    const instance = conta?.meta;
    if (!instance) return json({ error: "Nenhuma instância Meta ativa" }, 400);

    const sendResp = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${instance.phone_number_id}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${instance.access_token}`,
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: conversation.phone_number,
          type: "text",
          text: { body: content },
        }),
      },
    );

    let providerMessageId: string | null = null;
    if (sendResp.ok) {
      const result = await sendResp.json().catch(() => ({}));
      providerMessageId = result?.messages?.[0]?.id ?? null;
    } else {
      const err = await sendResp.json().catch(() => ({}));
      await admin.from("conversation_messages").insert({
        conversation_id, org_id: conversation.org_id, direction: "outbound",
        content, sent_by: user.id, type: "text", status: "failed",
      });
      return json({ error: err?.error?.message ?? "Meta recusou o envio." }, 400);
    }

    // O aviso de "mensagem enviada" do provedor pode chegar antes desta gravação;
    // gravarMensagemDoCrm corrige a mensagem em vez de falhar por id repetido.
    const { error: msgError } = await gravarMensagemDoCrm(admin, {
      conversation_id,
      org_id: conversation.org_id,
      direction: "outbound",
      content,
      sent_by: user.id,
      provider_message_id: providerMessageId,
      type: "text",
      status: "sent",
    });
    if (msgError) return json({ error: msgError.message }, 500);

    await admin
      .from("conversations")
      .update({
        last_message_at: new Date().toISOString(),
        last_message_preview: content.slice(0, 120),
        updated_at: new Date().toISOString(),
      })
      .eq("id", conversation_id);

    return json({ ok: true, provider_message_id: providerMessageId });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Erro inesperado" }, 500);
  }
});
