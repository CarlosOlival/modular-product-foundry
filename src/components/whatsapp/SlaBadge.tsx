import { useEffect, useState } from "react";
import { Timer } from "lucide-react";
import { formatWaitingTime, slaStatus, type ConversationForSla, type SlaConfigLite } from "@/lib/sla";
import { StatusPill, type TomStatus } from "@/components/StatusPill";

/**
 * Intensidade por nível, nos tons do DS (sem semáforo): dentro do SLA é neutro,
 * perto do limite é navy cheio e estourado é o contorno coral de erro real.
 * O nível também vai por extenso no aria-label.
 */
const LEVEL_TOM = {
  ok: "neutro",
  warning: "forte",
  breached: "alerta",
} as const satisfies Record<string, TomStatus>;

const LEVEL_LABEL = {
  ok: "dentro do SLA",
  warning: "perto do limite do SLA",
  breached: "SLA estourado",
} as const;

/** Relógio compartilhado do minuto atual — um tick por minuto para todos os badges. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

interface Props {
  conversation: ConversationForSla;
  config: SlaConfigLite | null | undefined;
}

/**
 * Badge de SLA na lista do inbox (Parte 8 do Sprint 10A): timer desde a
 * mensagem do cliente que está sem resposta, colorido pelo limite de primeira
 * resposta. Some quando não há nada aguardando ou o SLA não cobre o canal.
 */
export function SlaBadge({ conversation, config }: Props) {
  const now = useNow();
  const status = slaStatus(conversation, config, now);
  if (!status) return null;

  return (
    <StatusPill
      tom={LEVEL_TOM[status.level]}
      className="gap-1 tabular-nums"
      aria-label={`Aguardando resposta há ${formatWaitingTime(status.waitingMinutes)}, ${LEVEL_LABEL[status.level]}`}
      data-testid={`sla-badge-${status.level}`}
    >
      <Timer className="h-3 w-3" strokeWidth={1.5} aria-hidden />
      {formatWaitingTime(status.waitingMinutes)}
    </StatusPill>
  );
}
