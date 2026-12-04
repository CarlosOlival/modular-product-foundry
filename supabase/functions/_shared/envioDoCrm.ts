// O que o CRM envia pelo WhatsApp por QR code volta como aviso de "mensagem
// enviada" no webhook, igual ao que a pessoa digita no celular. Para o webhook
// não confundir os dois, todo envio do CRM deixa o id do provedor em um destes
// lugares: na própria mensagem da conversa, ou em whatsapp_envios_do_crm quando
// o envio não vira mensagem de conversa (lembrete de reunião, aviso ao time).
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

// Código do Postgres para valor repetido em coluna única (provider_message_id).
export const VALOR_REPETIDO = "23505";

/** Por quanto tempo o id de um envio sem conversa fica guardado. O aviso do provedor chega em segundos. */
const DIAS_DE_GUARDA_DO_ENVIO = 7;
const MS_POR_DIA = 24 * 60 * 60 * 1000;

interface MensagemDoCrm {
  conversation_id: string;
  provider_message_id?: string | null;
  [campo: string]: unknown;
}

/**
 * Grava na conversa uma mensagem que o CRM enviou. Se o aviso do provedor
 * chegou antes e a mensagem já entrou como "do celular", ela é corrigida com os
 * dados do CRM em vez de o envio falhar por id repetido: a mensagem já saiu, e
 * devolver erro faria a pessoa reenviar.
 */
export async function gravarMensagemDoCrm(
  admin: SupabaseClient, mensagem: MensagemDoCrm,
): Promise<{ error: { message: string; code?: string } | null }> {
  const { error } = await admin.from("conversation_messages").insert(mensagem);
  if (error?.code !== VALOR_REPETIDO || !mensagem.provider_message_id) return { error };

  const { error: erroAoCorrigir } = await admin.from("conversation_messages")
    .update({ ...mensagem, origem: null })
    .eq("provider_message_id", mensagem.provider_message_id)
    .eq("conversation_id", mensagem.conversation_id);
  return { error: erroAoCorrigir };
}

/**
 * Guarda o id de um envio que não vira mensagem de conversa. Nunca lança: o
 * envio já saiu; sem o registro, o pior caso é o aviso aparecer na conversa do
 * contato como enviado pelo celular, e o motivo fica no log.
 */
export async function registrarEnvioSemConversa(
  admin: SupabaseClient, orgId: string, providerMessageId: string | null,
): Promise<void> {
  if (!providerMessageId) return;
  const { error } = await admin.from("whatsapp_envios_do_crm")
    .upsert({ provider_message_id: providerMessageId, org_id: orgId }, { onConflict: "provider_message_id" });
  if (error) console.error(`[envioDoCrm] envio ${providerMessageId} não registrado: ${error.message}`);

  const limite = new Date(Date.now() - DIAS_DE_GUARDA_DO_ENVIO * MS_POR_DIA).toISOString();
  const { error: erroDaLimpeza } = await admin.from("whatsapp_envios_do_crm").delete().lt("enviado_em", limite);
  if (erroDaLimpeza) console.error(`[envioDoCrm] limpeza dos envios antigos falhou: ${erroDaLimpeza.message}`);
}

/** O CRM enviou esta mensagem sem gravá-la numa conversa? */
export async function foiEnvioSemConversa(admin: SupabaseClient, providerMessageId: string): Promise<boolean> {
  const { data, error } = await admin.from("whatsapp_envios_do_crm")
    .select("provider_message_id").eq("provider_message_id", providerMessageId).maybeSingle();
  if (error) throw new Error(`envios do CRM não lidos: ${error.message}`);
  return !!data;
}
