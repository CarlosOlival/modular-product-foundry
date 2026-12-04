// Regras do convite, sem rede: usadas por validate-signup e aceitar-convite.

export interface Convite {
  id: string;
  email: string;
  role: "admin" | "member";
  crm_role: "diretor" | "gerente" | "agente" | null;
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
}

/** Mesma forma gravada no banco (CHECK em public.invites): sem espaço nenhum, minúsculo. */
export function normalizarEmail(email: string): string {
  return email.replace(/\s/g, "").toLowerCase();
}

/** Aberto = nem aceito, nem cancelado, nem vencido. */
export function conviteAberto(convite: Convite, agora: Date = new Date()): boolean {
  if (convite.accepted_at || convite.revoked_at) return false;
  return new Date(convite.expires_at).getTime() > agora.getTime();
}

/** O convite aberto deste e-mail, se houver. */
export function conviteDoEmail(convites: Convite[], email: string, agora: Date = new Date()): Convite | null {
  const alvo = normalizarEmail(email);
  return convites.find((c) => normalizarEmail(c.email) === alvo && conviteAberto(c, agora)) ?? null;
}
