/**
 * Mensagens do Supabase Auth em português. O servidor responde em inglês e a
 * tela mostrava o texto cru ("This email address is not allowed..."). A busca é
 * pelo código do erro quando existe e, na falta dele, por um trecho da mensagem.
 */

interface ErroDoAuth {
  message?: string;
  code?: string;
  status?: number;
}

const POR_CODIGO: Record<string, string> = {
  invalid_credentials: "E-mail ou senha incorretos.",
  email_not_confirmed: "Confirme o seu e-mail antes de entrar. O link está na sua caixa de entrada.",
  user_already_exists: "Já existe uma conta com este e-mail. Entre com a sua senha ou use \"Esqueceu a senha?\".",
  email_exists: "Já existe uma conta com este e-mail. Entre com a sua senha ou use \"Esqueceu a senha?\".",
  weak_password: "Senha fraca. Use pelo menos 8 caracteres, misturando letras e números.",
  over_email_send_rate_limit: "Muitos e-mails enviados em pouco tempo. Aguarde alguns minutos e tente de novo.",
  over_request_rate_limit: "Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.",
  email_address_invalid: "Este endereço de e-mail não é aceito. Use um e-mail real, de um domínio que recebe mensagens.",
  email_address_not_authorized: "Este endereço de e-mail não é aceito. Use um e-mail real, de um domínio que recebe mensagens.",
  signup_disabled: "O cadastro está fechado. Peça um convite ao administrador da sua empresa.",
  user_banned: "Esta conta está bloqueada. Fale com o administrador da sua empresa.",
  same_password: "A nova senha precisa ser diferente da atual.",
  otp_expired: "Este link expirou ou já foi usado. Peça um novo.",
  session_expired: "Sua sessão expirou. Entre de novo.",
};

const POR_TRECHO: Array<[RegExp, string]> = [
  [/invalid login credentials/i, POR_CODIGO.invalid_credentials],
  [/email not confirmed/i, POR_CODIGO.email_not_confirmed],
  [/already (been )?registered|already exists/i, POR_CODIGO.user_already_exists],
  [/link is invalid or has expired|otp.*expired|token has expired/i, POR_CODIGO.otp_expired],
  [/should be different from the old password/i, POR_CODIGO.same_password],
  [/password should be|weak password|password is too/i, POR_CODIGO.weak_password],
  [/rate limit|too many requests|for security purposes/i, POR_CODIGO.over_request_rate_limit],
  [/email address .* (is )?(not allowed|invalid|not authorized)/i, POR_CODIGO.email_address_invalid],
  [/signups? not allowed|signup is disabled/i, POR_CODIGO.signup_disabled],
  [/failed to fetch|network/i, "Sem conexão com o servidor. Confira a internet e tente de novo."],
];

export const ERRO_GENERICO_DE_AUTH = "Não foi possível concluir agora. Tente de novo em instantes.";

export function erroDeAuthEmPortugues(erro: ErroDoAuth | null | undefined): string {
  if (!erro) return ERRO_GENERICO_DE_AUTH;
  if (erro.code && POR_CODIGO[erro.code]) return POR_CODIGO[erro.code];
  const texto = erro.message ?? "";
  for (const [padrao, mensagem] of POR_TRECHO) {
    if (padrao.test(texto)) return mensagem;
  }
  if (erro.status === 429) return POR_CODIGO.over_request_rate_limit;
  // Sem tradução: a pessoa vê o texto genérico, o original fica no console.
  console.warn("[auth] erro sem tradução", erro.code, erro.message);
  return ERRO_GENERICO_DE_AUTH;
}

/** Login barrado só porque a pessoa ainda não clicou no link de confirmação. */
export function emailNaoConfirmado(erro: ErroDoAuth | null | undefined): boolean {
  if (!erro) return false;
  return erro.code === "email_not_confirmed" || /email not confirmed/i.test(erro.message ?? "");
}

/**
 * Link de e-mail que voltou com erro (vencido ou já usado). O Supabase manda o
 * motivo no hash (fluxo implícito) ou na query (PKCE).
 */
export function erroDoLinkDeEmail(hash: string, search: string): string | null {
  for (const parte of [hash.replace(/^#/, ""), search.replace(/^\?/, "")]) {
    const params = new URLSearchParams(parte);
    if (!params.has("error") && !params.has("error_code")) continue;
    return erroDeAuthEmPortugues({
      code: params.get("error_code") ?? undefined,
      message: params.get("error_description") ?? "",
    });
  }
  return null;
}
