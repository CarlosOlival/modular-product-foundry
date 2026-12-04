// Regras puras da tela de Usuários. O banco confere as mesmas regras em
// remover_membro_inativo: a tela só evita oferecer o que seria recusado.

interface Membro {
  id: string;
  is_active: boolean;
  is_approved: boolean;
  role: "admin" | "member" | null;
}

/**
 * Remover é só para quem já está sem acesso (inativo ou recusado). Administrador
 * não fica sem acesso ao ser desativado, então primeiro perde o papel.
 */
export function podeSerRemovido(membro: Membro, quemEstaLogado: string | null | undefined): boolean {
  return !membro.is_active && membro.role !== "admin" && membro.id !== quemEstaLogado;
}

/** Quem pode ficar com a carteira de quem sai: usuários ativos e aprovados. */
export function herdeirosDaCarteira<T extends Membro>(equipe: readonly T[], removidoId: string): T[] {
  return equipe.filter((m) => m.id !== removidoId && m.is_active && m.is_approved);
}
