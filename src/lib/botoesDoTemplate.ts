/**
 * Botões e formatação do template de WhatsApp, do lado da tela.
 *
 * As regras dos botões existem também em
 * `supabase/functions/_shared/templateWhatsapp.ts`, que é quem decide: a tela
 * valida antes só para a pessoa não descobrir o erro depois de enviar. O teste
 * `botoesDoTemplate.test.ts` confere que os limites são os mesmos.
 */

export type TipoDeBotao = "QUICK_REPLY" | "URL" | "PHONE_NUMBER";

export interface BotaoDoTemplate {
  type: TipoDeBotao;
  text: string;
  url?: string;
  phone_number?: string;
}

/** Limites da Meta para botões de template. */
export const MAX_BOTOES = 10;
export const MAX_BOTOES_DE_LINK = 2;
export const MAX_BOTOES_DE_TELEFONE = 1;
export const MAX_TEXTO_DO_BOTAO = 25;
export const MAX_LINK_DO_BOTAO = 2000;
/** Limites da Meta para o corpo e o rodapé do template. */
export const MAX_CORPO_DO_TEMPLATE = 1024;
export const MAX_RODAPE_DO_TEMPLATE = 60;

export const ROTULO_DO_TIPO: Record<TipoDeBotao, string> = {
  QUICK_REPLY: "Resposta rápida",
  URL: "Link",
  PHONE_NUMBER: "Telefone",
};

const MAXIMO_POR_TIPO: Record<TipoDeBotao, number> = {
  QUICK_REPLY: MAX_BOTOES,
  URL: MAX_BOTOES_DE_LINK,
  PHONE_NUMBER: MAX_BOTOES_DE_TELEFONE,
};

const TELEFONE_INTERNACIONAL = /^\+\d{8,15}$/;

export function novoBotao(type: TipoDeBotao): BotaoDoTemplate {
  return { type, text: "", ...(type === "URL" ? { url: "" } : {}), ...(type === "PHONE_NUMBER" ? { phone_number: "" } : {}) };
}

/** Ainda cabe mais um botão deste tipo? */
export function podeAcrescentar(botoes: readonly BotaoDoTemplate[], type: TipoDeBotao): boolean {
  return botoes.length < MAX_BOTOES && botoes.filter((b) => b.type === type).length < MAXIMO_POR_TIPO[type];
}

/** Motivo que impede criar o template com estes botões, ou null quando está tudo certo. */
export function validarBotoes(botoes: readonly BotaoDoTemplate[]): string | null {
  if (botoes.some((b) => !b.text.trim())) return "Todo botão precisa de um texto.";
  if (botoes.some((b) => b.text.trim().length > MAX_TEXTO_DO_BOTAO)) {
    return `O texto do botão pode ter até ${MAX_TEXTO_DO_BOTAO} caracteres.`;
  }
  const textos = botoes.map((b) => b.text.trim().toLowerCase());
  if (new Set(textos).size !== textos.length) return "Dois botões não podem ter o mesmo texto.";
  if (botoes.length > MAX_BOTOES) return `O template pode ter até ${MAX_BOTOES} botões.`;

  const links = botoes.filter((b) => b.type === "URL");
  if (links.some((b) => !/^https:\/\/\S+$/.test((b.url ?? "").trim()))) return "O link do botão precisa começar com https://.";
  if (links.some((b) => (b.url ?? "").includes("{{"))) return "O link do botão não pode ter variável.";
  if (links.some((b) => (b.url ?? "").trim().length > MAX_LINK_DO_BOTAO)) return `O link do botão pode ter até ${MAX_LINK_DO_BOTAO} caracteres.`;
  if (links.length > MAX_BOTOES_DE_LINK) return `O template pode ter até ${MAX_BOTOES_DE_LINK} botões de link.`;

  const telefones = botoes.filter((b) => b.type === "PHONE_NUMBER");
  if (telefones.some((b) => !TELEFONE_INTERNACIONAL.test((b.phone_number ?? "").trim()))) {
    return "O telefone do botão precisa estar no formato +5511999990000.";
  }
  if (telefones.length > MAX_BOTOES_DE_TELEFONE) return `O template pode ter só ${MAX_BOTOES_DE_TELEFONE} botão de telefone.`;
  return null;
}

/** Os botões como a function espera: só os campos de cada tipo, sem espaço sobrando. */
export function botoesParaEnvio(botoes: readonly BotaoDoTemplate[]): BotaoDoTemplate[] {
  return botoes.map((b) => ({
    type: b.type,
    text: b.text.trim(),
    ...(b.type === "URL" ? { url: (b.url ?? "").trim() } : {}),
    ...(b.type === "PHONE_NUMBER" ? { phone_number: (b.phone_number ?? "").trim() } : {}),
  }));
}

export type EstiloDoTrecho = "negrito" | "italico" | "riscado" | null;

export interface TrechoFormatado {
  texto: string;
  estilo: EstiloDoTrecho;
}

const ESTILO_DO_MARCADOR: Record<string, Exclude<EstiloDoTrecho, null>> = {
  "*": "negrito",
  "_": "italico",
  "~": "riscado",
};

// Marcador de abertura no começo de uma palavra, texto sem quebra de linha e o
// mesmo marcador fechando no fim de uma palavra: é assim que o WhatsApp formata.
const TRECHO_MARCADO = /(?<![\p{L}\p{N}])([*_~])(?=\S)([^\n]*?\S)\1(?![\p{L}\p{N}])/gu;

/**
 * Quebra o texto nos trechos que o WhatsApp mostra em negrito (*assim*), itálico
 * (_assim_) e riscado (~assim~), para a prévia desenhar sem montar HTML.
 */
export function formatarWhatsapp(texto: string): TrechoFormatado[] {
  const trechos: TrechoFormatado[] = [];
  let cursor = 0;
  for (const achado of texto.matchAll(TRECHO_MARCADO)) {
    const inicio = achado.index ?? 0;
    if (inicio > cursor) trechos.push({ texto: texto.slice(cursor, inicio), estilo: null });
    trechos.push({ texto: achado[2], estilo: ESTILO_DO_MARCADOR[achado[1]] });
    cursor = inicio + achado[0].length;
  }
  if (cursor < texto.length) trechos.push({ texto: texto.slice(cursor), estilo: null });
  return trechos;
}
