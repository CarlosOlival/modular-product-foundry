// Primeiro acesso sem depender de e-mail.
//
// POR QUE: a confirmação de e-mail é uma opção do projeto (mailer_autoconfirm)
// e o remix não garante o valor. Com ela ligada, o primeiro admin cria a conta,
// o signUp volta sem sessão e a tela pede "verifique seu e-mail". Quem instala
// no cliente fica parado ali. A regra do produto é: o primeiro usuário vira
// admin e entra direto.
//
// Só confirma quando a instalação tem UMA conta, ela é do e-mail informado,
// ainda não foi confirmada e acabou de ser criada. Depois disso, nada passa.

/** Janela entre o signUp e a confirmação pelo servidor. */
export const JANELA_DO_CADASTRO_MS = 15 * 60_000;

export interface ContaDoAuth {
  id: string;
  email?: string | null;
  email_confirmed_at?: string | null;
  created_at: string;
}

export function quemConfirmarNoPrimeiroAcesso(
  contas: ContaDoAuth[],
  email: string,
  agora: Date = new Date(),
): string | null {
  if (contas.length !== 1) return null;
  const [conta] = contas;
  if (conta.email_confirmed_at) return null;
  if ((conta.email ?? "").trim().toLowerCase() !== email.trim().toLowerCase()) return null;
  const idade = agora.getTime() - new Date(conta.created_at).getTime();
  if (!(idade >= 0 && idade <= JANELA_DO_CADASTRO_MS)) return null;
  return conta.id;
}
