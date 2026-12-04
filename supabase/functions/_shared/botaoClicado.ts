// Clique do cliente em um botão de resposta rápida (do template ou de mensagem
// interativa). A mensagem já entra na conversa com o texto do botão; aqui o
// clique também vira evento de automação, para a empresa reagir a cada botão.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

/** Tipo do gatilho em automations.trigger. */
export const GATILHO_CLIQUE_NO_BOTAO = "template_button_clicked";

export interface BotaoClicado {
  texto: string;
  /** Identificador do botão definido por quem criou a mensagem, quando existe. */
  payload: string | null;
}

type Dados = Record<string, unknown>;
const objeto = (valor: unknown): Dados => (valor && typeof valor === "object" ? valor as Dados : {});
const texto = (valor: unknown): string | null => (typeof valor === "string" && valor.trim() ? valor : null);

const clique = (rotulo: unknown, payload: unknown): BotaoClicado | null => {
  const lido = texto(rotulo);
  return lido ? { texto: lido, payload: texto(payload) } : null;
};

/** Mensagem recebida pela Meta: `type: "button"` (template) ou `interactive.button_reply`. */
export function botaoClicadoNaMeta(msg: Dados): BotaoClicado | null {
  if (msg.type === "button") {
    const botao = objeto(msg.button);
    return clique(botao.text, botao.payload);
  }
  const resposta = objeto(objeto(msg.interactive).button_reply);
  return clique(resposta.title, resposta.id);
}

/**
 * Evento `message.received` do Zernio. O botão de template chega em
 * `metadata.buttonPayload`; o de mensagem interativa, em `interactiveType:
 * "button_reply"` com `interactiveId`. O metadata vem no corpo do evento ou
 * dentro da mensagem, conforme a versão.
 */
export function botaoClicadoNoZernio(body: Dados): BotaoClicado | null {
  const message = objeto(body.message);
  const metadata = { ...objeto(message.metadata), ...objeto(body.metadata) };
  if (texto(metadata.buttonPayload)) return clique(message.text, metadata.buttonPayload);
  if (metadata.interactiveType === "button_reply") return clique(message.text, metadata.interactiveId);
  return null;
}

/** Campos que as condições e as ações da automação enxergam. */
export function dadosDoGatilho(conversaId: string, canal: string, botao: BotaoClicado): Record<string, string> {
  return { conversation_id: conversaId, channel: canal, button_text: botao.texto, button_payload: botao.payload ?? "" };
}

/**
 * Enfileira as automações do gatilho. Nunca lança: a mensagem já entrou na
 * conversa, e derrubar o webhook por causa da automação faria o provedor
 * reentregar a mensagem.
 */
export async function avisarCliqueNoBotao(
  admin: SupabaseClient, orgId: string, conversaId: string, canal: string, botao: BotaoClicado,
): Promise<void> {
  const { error } = await admin.rpc("enqueue_automations", {
    p_org: orgId,
    p_trigger_type: GATILHO_CLIQUE_NO_BOTAO,
    p_trigger_data: dadosDoGatilho(conversaId, canal, botao),
  });
  if (error) console.error(`[botaoClicado] automações do clique não enfileiradas: ${error.message}`);
}
