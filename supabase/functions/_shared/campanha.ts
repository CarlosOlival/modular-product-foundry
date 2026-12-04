// Regras puras da campanha de WhatsApp (revisão de lançamento, P2-9).

/** Mais que o teto de execução de uma function: depois disso ninguém está enviando. */
export const CAMPANHA_TRAVADA_MS = 10 * 60 * 1000;

export interface EstadoDaCampanha {
  status: string;
  is_demo?: boolean | null;
  scheduled_at?: string | null;
  started_at?: string | null;
}

/** Agendada e com a hora vencida: é a vez dela sair pelo cron. */
export function agendadaVencida(c: EstadoDaCampanha, agora: Date): boolean {
  if (c.status !== "scheduled" || !c.scheduled_at) return false;
  const quando = new Date(c.scheduled_at).getTime();
  return Number.isFinite(quando) && quando <= agora.getTime();
}

/**
 * Por que a campanha não pode sair agora (null = pode). Uma execução que
 * estourou o tempo da function deixa a campanha em "sending" para sempre;
 * passado o prazo, retomar é seguro: só os destinatários "pending" saem.
 */
export function motivoParaNaoEnviar(c: EstadoDaCampanha, agora: Date): string | null {
  if (c.is_demo) return "Campanha de demonstração não é enviada.";
  if (c.status === "completed") return "Campanha já concluída.";
  if (c.status === "cancelled") return "Campanha cancelada.";
  const iniciou = c.started_at ? new Date(c.started_at).getTime() : 0;
  if (c.status === "sending" && agora.getTime() - iniciou < CAMPANHA_TRAVADA_MS) return "Campanha já está em envio.";
  return null;
}

// ---------------------------------------------------------------------------
// Variáveis do template ({{1}}, {{2}}, ...) preenchidas com dados do contato
// ---------------------------------------------------------------------------

/** De onde sai o valor de uma variável. As mesmas chaves estão em src/lib/campanhaVariaveis.ts. */
export const FONTES_DA_VARIAVEL = ["nome", "sobrenome", "nome_completo", "empresa", "email", "telefone", "fixo"] as const;
export type FonteDaVariavel = (typeof FONTES_DA_VARIAVEL)[number];

/**
 * Uma variável do template, na posição dela (o item 0 é o {{1}}). `valor` é o
 * texto da fonte "fixo" e, nas outras, o texto reserva para o contato que não
 * tem aquele dado.
 */
export interface VariavelDaCampanha {
  fonte: FonteDaVariavel;
  valor: string;
}

/** Dados do contato que uma variável pode usar. */
export interface ContatoDaCampanha {
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  telefone?: string | null;
  empresa?: string | null;
}

/** A Meta aceita no máximo isto de variáveis no corpo de um template. */
const MAX_VARIAVEIS = 20;
const MAX_TEXTO_DA_VARIAVEL = 1024;

/**
 * Lê `campaigns.variables`. É dado gravado pela tela: qualquer item fora do
 * formato invalida a lista inteira, porque trocar a posição das variáveis
 * mandaria o dado errado para o cliente. Lista vazia = campanha sem mapa.
 */
export function lerVariaveis(bruto: unknown): VariavelDaCampanha[] {
  if (!Array.isArray(bruto) || bruto.length > MAX_VARIAVEIS) return [];
  const lidas: VariavelDaCampanha[] = [];
  for (const item of bruto) {
    const fonte = (item as { fonte?: unknown } | null)?.fonte;
    if (typeof fonte !== "string" || !(FONTES_DA_VARIAVEL as readonly string[]).includes(fonte)) return [];
    const valor = (item as { valor?: unknown }).valor;
    lidas.push({ fonte: fonte as FonteDaVariavel, valor: typeof valor === "string" ? valor.slice(0, MAX_TEXTO_DA_VARIAVEL) : "" });
  }
  return lidas;
}

/** Lista gravada que `lerVariaveis` não aceitou: o disparo para, em vez de tratar a campanha como antiga. */
export function mapaDeVariaveisInvalido(bruto: unknown): boolean {
  if (bruto === null || bruto === undefined) return false;
  if (!Array.isArray(bruto)) return true;
  return bruto.length > 0 && lerVariaveis(bruto).length === 0;
}

/** O WhatsApp recusa variável com quebra de linha ou tabulação, e acima do limite. */
const emUmaLinha = (texto: string): string => texto.replace(/\s+/g, " ").trim().slice(0, MAX_TEXTO_DA_VARIAVEL);

function dadoDoContato(fonte: FonteDaVariavel, contato: ContatoDaCampanha | null): string {
  if (!contato) return "";
  if (fonte === "nome") return contato.first_name ?? "";
  if (fonte === "sobrenome") return contato.last_name ?? "";
  if (fonte === "nome_completo") return [contato.first_name, contato.last_name].filter(Boolean).join(" ");
  if (fonte === "empresa") return contato.empresa ?? "";
  if (fonte === "email") return contato.email ?? "";
  if (fonte === "telefone") return contato.telefone ?? "";
  return "";
}

/** Valores das variáveis para um contato, na ordem do template. */
export function parametrosDaCampanha(variaveis: readonly VariavelDaCampanha[], contato: ContatoDaCampanha | null): string[] {
  return variaveis.map((v) => emUmaLinha(dadoDoContato(v.fonte, contato)) || emUmaLinha(v.valor));
}

const PLACEHOLDER_DO_TEXTO = /\{\{(\w+)\}\}/g;

function camposDoTexto(contato: ContatoDaCampanha | null): Record<string, string> {
  return { nome: contato?.first_name ?? "", empresa: contato?.empresa ?? "" };
}

/** Texto livre da campanha com {{nome}} e {{empresa}} no lugar. */
export function textoDaCampanha(texto: string, contato: ContatoDaCampanha | null): string {
  const campos = camposDoTexto(contato);
  return texto.replace(PLACEHOLDER_DO_TEXTO, (_m, chave: string) => campos[chave] ?? "");
}

/**
 * Campanha criada antes do mapa de variáveis: os valores do template saem dos
 * {{nome}} e {{empresa}} do texto, na ordem em que aparecem.
 */
export function parametrosDoTexto(texto: string, contato: ContatoDaCampanha | null): string[] {
  const campos = camposDoTexto(contato);
  return [...texto.matchAll(PLACEHOLDER_DO_TEXTO)].map((m) => campos[m[1]] ?? "");
}

/** Número (a partir de 1) da primeira variável sem valor, ou null quando todas têm. */
export function variavelVazia(parametros: readonly string[]): number | null {
  const indice = parametros.findIndex((p) => !p.trim());
  return indice < 0 ? null : indice + 1;
}

// ---------------------------------------------------------------------------
// O destino do envio precisa ser o do contato
// ---------------------------------------------------------------------------

/** O que identifica o contato num canal. */
export interface ContatoComDestino {
  org_id?: string | null;
  phone?: string | null;
  whatsapp_phone?: string | null;
  custom_fields?: unknown;
}

const soDigitos = (v: unknown): string => (typeof v === "string" ? v.replace(/\D/g, "") : "");

/**
 * O destinatário guarda o destino (telefone ou identificador do canal) e o
 * contato em colunas separadas. Os dados do contato só podem ir para o destino
 * que é dele, e só se ele for da organização da campanha: sem isso, o e-mail ou
 * o telefone de um contato sairia para o número de outra pessoa.
 */
export function destinoEhDoContato(contato: ContatoComDestino, alvo: { orgId: string; destino: string; canal: string }): boolean {
  if (!contato.org_id || contato.org_id !== alvo.orgId || !alvo.destino) return false;
  if (alvo.canal === "whatsapp") {
    const destino = soDigitos(alvo.destino);
    return destino !== "" && [contato.whatsapp_phone, contato.phone].some((telefone) => soDigitos(telefone) === destino);
  }
  const campos = contato.custom_fields;
  if (!campos || typeof campos !== "object" || Array.isArray(campos)) return false;
  return (campos as Record<string, unknown>).channel_contact_id === alvo.destino;
}
