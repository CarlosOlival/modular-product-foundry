import type { AppRole, CrmRole } from "@/types/auth";

/**
 * Vendedor vê só a própria carteira: quem não é admin, gerente nem diretor.
 * Membro sem função no CRM conta como vendedor (na dúvida, a regra fecha).
 * A trava de verdade é a policy carteira_do_vendedor no banco; aqui a tela só
 * esconde o que ele não pode usar (filtro por usuário, escolha de responsável).
 */
export function carteiraRestrita(role: AppRole | null, crmRole: CrmRole | null | undefined): boolean {
  if (role === "admin") return false;
  return crmRole !== "gerente" && crmRole !== "diretor";
}
