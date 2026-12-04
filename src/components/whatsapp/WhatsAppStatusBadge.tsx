import { VIA_CONVERSATION_STATUS } from "@/lib/via-colors";
import { iaRespondeNaConversa, type SituacaoDaIA } from "@/lib/iaDaConversa";
import type { ConversationStatus } from "@/hooks/useConversations";

type Props = {
  status: ConversationStatus;
  /** Número por onde a conversa entrou: a IA pode estar desligada só nele. */
  channelAccountId?: string | null;
  /** Conversa do Modo Demonstração. */
  isDemo?: boolean | null;
  /** IA da empresa e dos números; null enquanto não foi lida. */
  situacaoDaIA: SituacaoDaIA | null;
};

/**
 * Selo da conversa: IA ativa, aguardando atendente, atendimento humano ou
 * encerrada. "IA ativa" só aparece quando a IA responde de fato: a conversa
 * nasce com o status da IA mesmo com a IA desligada, e o selo mentia.
 */
export function WhatsAppStatusBadge({ status, channelAccountId, isDemo, situacaoDaIA }: Props) {
  // Sem a configuração lida, nada a afirmar sobre a IA: o selo espera.
  if (status === "ai_active" && !situacaoDaIA) return null;

  const semIA = status === "ai_active" && situacaoDaIA
    && !iaRespondeNaConversa({ status, channel_account_id: channelAccountId, is_demo: isDemo }, situacaoDaIA);
  if (semIA) {
    return (
      <span
        className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
        style={{ background: "var(--via-surface)", color: "var(--via-text-body)", border: "1px solid var(--via-border)" }}
        title="A IA está desligada para esta conversa. Alguém da equipe precisa responder."
        data-testid="status-conversa-sem-ia"
      >
        Aguardando atendente
      </span>
    );
  }

  const { bg, text, label } = VIA_CONVERSATION_STATUS[status];
  return (
    <span
      className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
      style={{ background: bg, color: text }}
      data-testid={`status-conversa-${status}`}
    >
      {label}
    </span>
  );
}
