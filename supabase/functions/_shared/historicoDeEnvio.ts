// Disparo de campanha no histórico da conversa do contato.
//
// POR QUE ISSO EXISTE: o disparo só atualizava campaign_recipients. A resposta
// do lead abria uma conversa sem a mensagem que a provocou, e quem atendia não
// sabia do que o cliente estava falando.
//
// O disparo NÃO cria conversa. Criar uma por destinatário geraria um aviso de
// "conversa sem agente" e um evento de conversa iniciada para cada envio, e
// tiraria do webhook a criação que abre o negócio e pontua o lead. Por isso:
//  - contato que já tem conversa: o envio entra nela na hora (dispatcher);
//  - contato sem conversa: o texto fica em campaign_recipients.sent_content e
//    entra na conversa quando o lead responder e ela nascer (webhooks).
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const PREVIEW_MAX = 120;
/** Disparo mais antigo que isto não é a mensagem que o lead está respondendo. */
const JANELA_DO_DISPARO_MS = 30 * 24 * 60 * 60 * 1000;
/**
 * Marca em conversation_messages.origem: mensagem de campanha não conta como
 * primeira resposta do atendimento (gatilho record_first_response).
 */
const ORIGEM_CAMPANHA = "campanha";

/** O mesmo destino com e sem o "+" na frente: o cadastro do contato varia, o webhook manda sem. */
export function formasDoDestino(destino: string): string[] {
  const semMais = destino.replace(/^\+/, "");
  return semMais === destino ? [destino, `+${destino}`] : [destino, semMais];
}

export interface EnvioDaCampanha {
  orgId: string;
  /** Conta de canal que enviou: a conversa é a do número por onde a mensagem saiu. */
  contaId: string;
  provider: string;
  canal: string;
  /** Telefone (WhatsApp) ou identificador do contato no canal. */
  destino: string;
  conteudo: string;
  providerMessageId: string | null;
  enviadoEm: string;
}

/**
 * Grava o envio na conversa que o contato já tem com este número. Devolve o id
 * da conversa, ou null quando ela ainda não existe (ou não deu para gravar).
 *
 * Nunca lança: a mensagem já saiu e, no WhatsApp oficial, já foi cobrada. Falhar
 * aqui faria quem disparou reenviar para o mesmo contato; o erro fica no log.
 */
export async function gravarEnvioNaConversaExistente(admin: SupabaseClient, envio: EnvioDaCampanha): Promise<string | null> {
  try {
    // contaId vem de channel_accounts (uuid lido do banco), não do corpo de uma chamada.
    const { data: conversa } = await admin.from("conversations").select("id")
      .eq("org_id", envio.orgId).eq("channel", envio.canal).eq("provider", envio.provider)
      .in("phone_number", formasDoDestino(envio.destino))
      .or(`channel_account_id.eq.${envio.contaId},channel_account_id.is.null`)
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .limit(1).maybeSingle();
    if (!conversa) return null;

    const { error } = await admin.from("conversation_messages").insert({
      conversation_id: conversa.id,
      org_id: envio.orgId,
      direction: "outbound",
      content: envio.conteudo,
      provider_message_id: envio.providerMessageId,
      type: "text",
      status: "sent",
      sent_at: envio.enviadoEm,
      origem: ORIGEM_CAMPANHA,
    });
    if (error) {
      console.error(`[historico] disparo para ${envio.destino} saiu, mas não entrou na conversa ${conversa.id}: ${error.message}`);
      return null;
    }
    const { error: erroDaPrevia } = await admin.from("conversations")
      .update({ last_message_at: envio.enviadoEm, last_message_preview: envio.conteudo.slice(0, PREVIEW_MAX), updated_at: envio.enviadoEm })
      .eq("id", conversa.id);
    if (erroDaPrevia) console.error(`[historico] prévia da conversa ${conversa.id} não atualizada: ${erroDaPrevia.message}`);
    return conversa.id as string;
  } catch (erro) {
    console.error(`[historico] disparo para ${envio.destino} saiu, mas não entrou na conversa: ${erro instanceof Error ? erro.message : String(erro)}`);
    return null;
  }
}

/**
 * Conversa que acabou de nascer pela resposta do lead: traz para ela os disparos
 * que ele recebeu e ainda não estavam em conversa nenhuma, com o horário em que
 * saíram (ficam antes da resposta). Devolve quantos entraram.
 *
 * A reserva (`conversation_id` de null para esta conversa) é o que impede duas
 * mensagens simultâneas do lead de gravarem o mesmo disparo duas vezes. Nunca
 * lança: é histórico, e não pode derrubar o recebimento da mensagem.
 */
export async function trazerDisparosParaAConversa(
  admin: SupabaseClient, alvo: { orgId: string; conversationId: string; destino: string; contaId: string | null; agora?: Date },
): Promise<number> {
  try {
    const desde = new Date((alvo.agora ?? new Date()).getTime() - JANELA_DO_DISPARO_MS).toISOString();
    let reserva = admin.from("campaign_recipients")
      .update({ conversation_id: alvo.conversationId })
      .eq("org_id", alvo.orgId).eq("status", "sent").is("conversation_id", null)
      .in("phone_number", formasDoDestino(alvo.destino))
      .not("sent_content", "is", null).gte("sent_at", desde);
    // Só o que saiu pelo número desta conversa (ou sem número gravado). contaId
    // vem de channel_accounts, não do corpo da chamada.
    if (alvo.contaId) reserva = reserva.or(`channel_account_id.eq.${alvo.contaId},channel_account_id.is.null`);
    const { data: reservados, error } = await reserva.select("id, sent_content, provider_message_id, sent_at");
    if (error) {
      console.error(`[historico] disparos de ${alvo.destino} não foram lidos: ${error.message}`);
      return 0;
    }
    const disparos = [...(reservados ?? [])].sort((a, b) => String(a.sent_at).localeCompare(String(b.sent_at)));
    if (!disparos.length) return 0;

    const { error: erroDasMensagens } = await admin.from("conversation_messages").insert(disparos.map((d) => ({
      conversation_id: alvo.conversationId,
      org_id: alvo.orgId,
      direction: "outbound",
      content: d.sent_content,
      provider_message_id: d.provider_message_id,
      type: "text",
      status: "sent",
      sent_at: d.sent_at,
      origem: ORIGEM_CAMPANHA,
    })));
    if (erroDasMensagens) {
      console.error(`[historico] disparos de ${alvo.destino} não entraram na conversa ${alvo.conversationId}: ${erroDasMensagens.message}`);
      // Devolve a reserva: a próxima conversa do lead tenta de novo.
      await admin.from("campaign_recipients").update({ conversation_id: null }).in("id", disparos.map((d) => d.id));
      return 0;
    }
    return disparos.length;
  } catch (erro) {
    console.error(`[historico] disparos de ${alvo.destino} não entraram na conversa: ${erro instanceof Error ? erro.message : String(erro)}`);
    return 0;
  }
}
