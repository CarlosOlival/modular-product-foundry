// Quem pode usar as functions de usuário logado.
//
// POR QUE ISSO EXISTE: o RLS já fecha a organização para conta pendente ou
// inativa (current_org_id exige is_approved AND is_active, migration
// 20261013160000), mas as functions usam a service role e passam por fora do
// RLS. Sem esta checagem, quem acabou de se cadastrar em /auth mandava e-mail
// pelo Resend do cliente e trocava o servidor de WhatsApp antes de ser aprovado.

export interface PerfilDeAcesso {
  org_id: string | null;
  is_approved: boolean | null;
  is_active: boolean | null;
}

export type Acesso =
  | { ok: true; userId: string; orgId: string; ehAdmin: boolean }
  | { ok: false; status: 401 | 403 | 500; erro: string };

/** Regra pura: mesma de current_org_id, mais a exigência opcional de admin. */
export function decidirAcesso(
  userId: string | null,
  perfil: PerfilDeAcesso | null,
  ehAdmin: boolean,
  exigirAdmin = false,
): Acesso {
  if (!userId) return { ok: false, status: 401, erro: "Não autorizado" };
  if (!perfil?.org_id) return { ok: false, status: 403, erro: "Usuário sem organização" };
  if (!perfil.is_active) return { ok: false, status: 403, erro: "Conta desativada" };
  if (!perfil.is_approved) return { ok: false, status: 403, erro: "Conta aguardando aprovação do administrador" };
  if (exigirAdmin && !ehAdmin) return { ok: false, status: 403, erro: "Apenas administradores" };
  return { ok: true, userId, orgId: perfil.org_id, ehAdmin };
}

// Só o que esta função usa do client; tipar pelo createClient genérico briga
// com o client de cada function (mesmo motivo de _shared/seguranca.ts).
interface Filtro {
  eq: (coluna: string, valor: string) => Filtro;
  maybeSingle: () => PromiseLike<{ data: unknown; error?: { message: string } | null }>;
}
interface Admin {
  auth: { getUser: (token: string) => PromiseLike<{ data: { user: { id: string } | null } | null }> };
  from: (tabela: string) => { select: (colunas: string) => Filtro };
}

/** Lê o usuário do Authorization e devolve o acesso já decidido. */
export async function usuarioAprovado(
  req: Request,
  admin: Admin,
  opcoes: { exigirAdmin?: boolean } = {},
): Promise<Acesso> {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return decidirAcesso(null, null, false);

  const { data: userData } = await admin.auth.getUser(token);
  const userId: string | null = userData?.user?.id ?? null;
  if (!userId) return decidirAcesso(null, null, false);

  const [perfilR, papelR] = await Promise.all([
    admin.from("profiles").select("org_id, is_approved, is_active").eq("id", userId).maybeSingle(),
    admin.from("user_roles").select("role").eq("user_id", userId).eq("role", "admin").maybeSingle(),
  ]);
  // Banco indisponível não é falta de permissão: falha alto, com o motivo no log.
  const falha = perfilR.error ?? papelR.error;
  if (falha) {
    console.error(`[usuario] não deu para conferir o acesso: ${falha.message}`);
    return { ok: false, status: 500, erro: "Não deu para conferir o acesso. Tente de novo." };
  }
  return decidirAcesso(userId, (perfilR.data as PerfilDeAcesso | null) ?? null, !!papelR.data, opcoes.exigirAdmin);
}
