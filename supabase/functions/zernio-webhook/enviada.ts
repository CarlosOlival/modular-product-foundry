// Evento `message.sent` do Zernio: mensagem que saiu por fora do CRM (no
// aplicativo do WhatsApp Business, em número com Coexistence, ou no painel do
// Zernio) entra na conversa. O que o próprio CRM enviou volta pelo mesmo evento
// e é reconhecido pelo id ou pelo texto (ver _shared/mensagemDoCelular.ts).
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { gravarEnviadaPorFora } from "../_shared/enviadaPorFora.ts";
import { conteudoEnviado, enviadaNoZernio, type TipoDeMensagem } from "../_shared/mensagemDoCelular.ts";

/** Anexo da mensagem, já identificado pelo webhook, com o jeito de guardá-lo. */
export interface AnexoEnviado {
  tipo: Exclude<TipoDeMensagem, "text">;
  guardar: (conversaId: string, idNoProvedor: string) => Promise<string | null>;
}

/**
 * Conversa do CRM que corresponde à do Zernio: pelo id da conversa no Zernio e,
 * para a conversa que nasceu de abordagem ativa e ainda não tem esse id, pelo
 * identificador do outro lado no mesmo canal.
 */
async function conversaDoZernio(
  admin: SupabaseClient, orgId: string, plataforma: string, conversaNoZernio: string | null, participante: string | null,
): Promise<string | null> {
  const base = () => admin.from("conversations").select("id").eq("org_id", orgId).eq("provider", "zernio");
  if (conversaNoZernio) {
    const { data, error } = await base().eq("provider_conversation_id", conversaNoZernio).limit(1).maybeSingle();
    if (error) throw new Error(`conversa do Zernio não lida: ${error.message}`);
    if (data) return data.id as string;
  }
  if (!participante) return null;
  const { data, error } = await base().eq("channel", plataforma).eq("phone_number", participante)
    .order("last_message_at", { ascending: false, nullsFirst: false }).limit(1).maybeSingle();
  if (error) throw new Error(`conversa do Zernio não lida: ${error.message}`);
  return (data?.id as string | undefined) ?? null;
}

/**
 * Devolve o que foi feito, em texto, para o log. Conversa nova não é criada
 * aqui: quem a empresa procura por fora vira conversa quando responder.
 */
export async function registrarEnviadaNoZernio(
  admin: SupabaseClient, orgId: string, body: Record<string, unknown>, anexo: AnexoEnviado | null,
): Promise<string> {
  const lida = enviadaNoZernio(body, Date.now());
  if (typeof lida === "string") return lida;

  const conteudo = conteudoEnviado(anexo?.tipo ?? "text", lida.texto);
  if (!conteudo) return "enviada sem texto nem mídia";

  const conversaId = await conversaDoZernio(admin, orgId, lida.plataforma, lida.conversaNoZernio, lida.participante);
  if (!conversaId) return "enviada para quem ainda não tem conversa";

  return await gravarEnviadaPorFora(admin, {
    orgId,
    conversaId,
    ids: lida.ids,
    conteudo,
    origem: lida.origem,
    enviadaEm: lida.enviadaEm,
    guardarMidia: async () => (anexo ? await anexo.guardar(conversaId, lida.ids[0]) : null),
  });
}
