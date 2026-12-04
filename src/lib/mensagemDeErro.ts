import { ERRO_GENERICO_DE_AUTH, erroDeAuthEmPortugues } from "@/lib/erroDeAuth";

/**
 * Texto de erro que a pessoa vê na tela. O detalhe técnico vai para o console,
 * nunca para o toast.
 *
 * REGRA PARA SEPARAR "MENSAGEM NOSSA" DE "MENSAGEM CRUA":
 *
 * - Nossa: um `Error` criado pelo código do app, ou seja, a classe é `Error`
 *   (ou uma classe do app cujo nome começa com "Erro", como `ErroVozes`) e o
 *   objeto não traz campos de transporte (`details`, `hint`, `status`,
 *   `context`). É o caso de `throw new Error("Escreva a mensagem.")` e da
 *   mensagem em português que `erroDeFunction` já extraiu da edge function.
 *   Esse texto foi escrito para o usuário e é mantido.
 * - Crua: todo o resto. O `{ error }` do PostgREST é um objeto simples com
 *   `code`, `details` e `hint`; erros de biblioteca têm nome próprio
 *   (`PostgrestError`, `AuthApiError`, `FunctionsHttpError`, `TypeError` do
 *   `fetch`, `AbortError`). Esses viram uma frase conhecida ou o texto padrão
 *   com o contexto da ação.
 *
 * Os casos conhecidos (sem rede, sessão, permissão, duplicado etc.) são
 * reconhecidos em qualquer erro, inclusive num `Error` nosso que embrulhou o
 * texto do banco, para que "permission denied" nunca chegue à tela.
 */

export const MSG = {
  semConexao: "Sem conexão com o servidor. Confira a internet e tente de novo.",
  sessaoExpirada: "Sua sessão expirou. Entre de novo.",
  semPermissao: "Você não tem permissão para isso. Peça a um administrador.",
  duplicado: "Já existe um registro com esses dados.",
  ligadoAOutros: "Este item está ligado a outros registros e não pode ser alterado assim.",
  formatoInvalido: "Algum campo está num formato inválido.",
  demorou: "O servidor demorou para responder. Tente de novo em instantes.",
  muitasTentativas: "Muitas tentativas seguidas. Espere um minuto e tente de novo.",
} as const;

const POR_CODIGO: Record<string, string> = {
  "42501": MSG.semPermissao,
  "23505": MSG.duplicado,
  "23503": MSG.ligadoAOutros,
  "22P02": MSG.formatoInvalido,
  "57014": MSG.demorou,
  PGRST301: MSG.sessaoExpirada,
  PGRST303: MSG.sessaoExpirada,
};

const POR_STATUS: Record<number, string> = {
  401: MSG.sessaoExpirada,
  403: MSG.semPermissao,
  408: MSG.demorou,
  429: MSG.muitasTentativas,
  504: MSG.demorou,
};

const POR_TRECHO: ReadonlyArray<readonly [RegExp, string]> = [
  [/failed to fetch|networkerror|network request failed|load failed/i, MSG.semConexao],
  [/jwt expired|invalid jwt|jwt.*(expired|invalid)|refresh token/i, MSG.sessaoExpirada],
  [/permission denied|row[- ]level security|forbidden/i, MSG.semPermissao],
  [/duplicate key|unique constraint/i, MSG.duplicado],
  [/foreign key/i, MSG.ligadoAOutros],
  [/invalid input (syntax|value)/i, MSG.formatoInvalido],
  [/time[d ]?out|timed out|aborted/i, MSG.demorou],
  [/rate limit|too many requests/i, MSG.muitasTentativas],
];

const CAMPOS_DE_TRANSPORTE = ["details", "hint", "status", "context"] as const;

interface Campos {
  nome: string;
  mensagem: string;
  codigo: string;
  status: number | undefined;
}

function lerCampos(erro: unknown): Campos {
  if (typeof erro === "string") return { nome: "", mensagem: erro, codigo: "", status: undefined };
  if (!erro || typeof erro !== "object") return { nome: "", mensagem: "", codigo: "", status: undefined };
  const e = erro as Record<string, unknown>;
  const contexto = e.context as { status?: unknown } | undefined;
  const status = typeof e.status === "number" ? e.status : typeof contexto?.status === "number" ? contexto.status : undefined;
  return {
    nome: typeof e.name === "string" ? e.name : "",
    mensagem: typeof e.message === "string" ? e.message.trim() : "",
    codigo: typeof e.code === "string" ? e.code : "",
    status,
  };
}

function ehMensagemNossa(erro: unknown, nome: string): boolean {
  if (!(erro instanceof Error)) return false;
  if (nome !== "Error" && !/^Erro[A-Z]/.test(nome)) return false;
  return CAMPOS_DE_TRANSPORTE.every((campo) => !(campo in erro));
}

function traducaoConhecida({ nome, mensagem, codigo, status }: Campos): string | null {
  if (POR_CODIGO[codigo]) return POR_CODIGO[codigo];
  if (status !== undefined && POR_STATUS[status]) return POR_STATUS[status];
  if (nome === "AbortError" || nome === "TimeoutError") return MSG.demorou;
  for (const [padrao, frase] of POR_TRECHO) {
    if (padrao.test(mensagem)) return frase;
  }
  return null;
}

export function mensagemDeErro(erro: unknown, contexto: string): string {
  console.error(`[erro] ${contexto}`, erro);
  const campos = lerCampos(erro);

  if (campos.nome.startsWith("Auth")) {
    const traduzida = erroDeAuthEmPortugues({ message: campos.mensagem, code: campos.codigo, status: campos.status });
    if (traduzida !== ERRO_GENERICO_DE_AUTH) return traduzida;
  }

  const conhecida = traducaoConhecida(campos);
  if (conhecida) return conhecida;

  if (campos.mensagem && ehMensagemNossa(erro, campos.nome)) return campos.mensagem;

  return `Não foi possível ${contexto}. Tente de novo; se continuar, avise um administrador.`;
}
