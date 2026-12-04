import { CONTACT_STATUS_LABEL, type ContactStatus } from "@/hooks/useContacts";
import { StatusPill, type TomStatus } from "@/components/StatusPill";

/**
 * Status do contato na pill canônica do DS (tons de navy, sem semáforo):
 * cliente é o estado mais forte, perdido fica neutro.
 */
const TOM_DO_STATUS: Record<ContactStatus, TomStatus> = {
  lead: "neutro",
  prospect: "suave",
  customer: "forte",
  churned: "neutro",
};

export function ContactStatusBadge({ status }: { status: ContactStatus }) {
  return <StatusPill tom={TOM_DO_STATUS[status]}>{CONTACT_STATUS_LABEL[status]}</StatusPill>;
}
