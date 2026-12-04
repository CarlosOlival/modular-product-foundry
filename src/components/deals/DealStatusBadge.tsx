import { StatusPill, type TomStatus } from "@/components/StatusPill";
import type { DealStatus } from "@/hooks/useDeals";

const STATUS: Record<DealStatus, { tom: TomStatus; label: string }> = {
  open: { tom: "suave", label: "Em aberto" },
  won: { tom: "forte", label: "Ganho" },
  lost: { tom: "neutro", label: "Perdido" },
};

/** Badge de status do deal (Em aberto / Ganho / Perdido), em tons de navy do DS. */
export function DealStatusBadge({ status }: { status: DealStatus }) {
  const { tom, label } = STATUS[status];
  return <StatusPill tom={tom}>{label}</StatusPill>;
}
