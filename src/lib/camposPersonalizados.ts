/**
 * Campos personalizados de Contatos, Empresas e Negócios.
 *
 * A definição de cada campo fica em `custom_field_definitions` (uma por
 * entidade) e o valor em `custom_fields` do registro, pela `field_key`. O mesmo
 * `custom_fields` guarda o rastreio do lead (utm_*, gclid...) e os dados do
 * canal, gravados pelo servidor: aqui só se lê e se grava o que tem definição,
 * e o resto passa intacto.
 */

export const ENTIDADES = [
  { valor: "contact", rotulo: "Contatos" },
  { valor: "company", rotulo: "Empresas" },
  { valor: "deal", rotulo: "Negócios" },
] as const;
export type EntidadeDoCampo = (typeof ENTIDADES)[number]["valor"];

export const TIPOS_DE_CAMPO = [
  { valor: "text", rotulo: "Texto" },
  { valor: "number", rotulo: "Número" },
  { valor: "date", rotulo: "Data" },
  { valor: "boolean", rotulo: "Sim ou não" },
  { valor: "select", rotulo: "Lista (uma opção)" },
  { valor: "multi_select", rotulo: "Lista (várias opções)" },
] as const;
export type TipoDoCampo = (typeof TIPOS_DE_CAMPO)[number]["valor"];

export interface DefinicaoDoCampo {
  id: string;
  entity_type: string;
  field_key: string;
  field_label: string;
  field_type: string;
  options: unknown;
  is_required: boolean;
  field_order: number;
}

/** Valor de um campo no formulário: texto (texto, número, data, lista), sim/não ou várias opções. */
export type ValorNoFormulario = string | boolean | string[];
export type ValoresDosCampos = Record<string, ValorNoFormulario>;

const MAX_CHAVE = 40;

/**
 * Chaves de `custom_fields` que o sistema grava sozinho (rastreio, anúncio,
 * canal, integrações). Um campo com uma dessas chaves seria sobrescrito pelo
 * servidor ou apareceria com dado que a pessoa não digitou.
 */
const CHAVES_DO_SISTEMA = new Set([
  "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "fbclid", "referrer", "landing_page",
  "ctwa_clid", "anuncio_url", "anuncio_id", "anuncio_campanha_id", "anuncio_conjunto_id", "anuncio_formulario_id",
  "anuncio_plataforma", "origem", "channel", "channel_contact_id", "instagram", "external_id",
]);

const temListaDeOpcoes = (tipo: string): boolean => tipo === "select" || tipo === "multi_select";

/** "Série do Aluno" vira "serie_do_aluno". */
export function chaveDoRotulo(rotulo: string): string {
  return rotulo
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "_")
    .slice(0, MAX_CHAVE).replace(/^_+|_+$/g, "");
}

/** Opções de um campo de lista, como vieram do banco (jsonb). */
export function opcoesDoCampo(options: unknown): string[] {
  if (!Array.isArray(options)) return [];
  return options.filter((o): o is string => typeof o === "string" && o.trim() !== "").map((o) => o.trim());
}

export interface RascunhoDoCampo {
  rotulo: string;
  tipo: TipoDoCampo;
  opcoes: string[];
}

/** A chave é gravada pelo sistema (rastreio, canal, integração) e não pode ser campo personalizado. */
export const ehChaveDoSistema = (chave: string): boolean => CHAVES_DO_SISTEMA.has(chave);

/**
 * Por que o campo não pode ser salvo (null = pode). `emEdicao` é o próprio
 * campo, ao editar: a chave dele não muda com o nome, então na edição só o nome
 * é conferido.
 */
export function motivoDaDefinicao(
  rascunho: RascunhoDoCampo, existentes: readonly DefinicaoDoCampo[], emEdicao?: DefinicaoDoCampo | null,
): string | null {
  const rotulo = rascunho.rotulo.trim();
  if (!rotulo) return "Dê um nome ao campo.";
  const outros = existentes.filter((d) => d.id !== emEdicao?.id);
  if (outros.some((d) => d.field_label.trim().toLowerCase() === rotulo.toLowerCase())) return "Já existe um campo com esse nome.";
  if (!emEdicao) {
    const chave = chaveDoRotulo(rotulo);
    if (!chave) return "Dê um nome ao campo.";
    if (CHAVES_DO_SISTEMA.has(chave)) return `O nome "${rotulo}" é usado pelo sistema. Escolha outro.`;
    // A chave fica ocupada mesmo que o campo dono dela tenha sido renomeado.
    if (outros.some((d) => d.field_key === chave)) return `Já existe um campo com esse nome (hoje chamado "${outros.find((d) => d.field_key === chave)!.field_label}").`;
  }
  if (temListaDeOpcoes(rascunho.tipo)) {
    const opcoes = opcoesDoCampo(rascunho.opcoes);
    if (opcoes.length < 2) return "Cadastre pelo menos duas opções.";
    if (new Set(opcoes.map((o) => o.toLowerCase())).size !== opcoes.length) return "Há opções repetidas.";
  }
  return null;
}

const comoRegistro = (v: unknown): Record<string, unknown> =>
  (v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {});

/** Valor gravado, no formato que o formulário usa. Tipo errado vira vazio. */
function valorParaOFormulario(def: DefinicaoDoCampo, gravado: unknown): ValorNoFormulario {
  if (def.field_type === "boolean") return gravado === true;
  if (def.field_type === "multi_select") {
    return Array.isArray(gravado) ? gravado.filter((v): v is string => typeof v === "string") : [];
  }
  if (typeof gravado === "number" && Number.isFinite(gravado)) return String(gravado);
  return typeof gravado === "string" ? gravado : "";
}

/** Valores de um registro para preencher o formulário, só dos campos definidos. */
export function valoresIniciais(definicoes: readonly DefinicaoDoCampo[], customFields: unknown): ValoresDosCampos {
  const gravado = comoRegistro(customFields);
  return Object.fromEntries(definicoes.map((def) => [def.field_key, valorParaOFormulario(def, gravado[def.field_key])]));
}

/**
 * Número como a pessoa digita no Brasil: "1.234,56", "1234,5", "1234.56" e
 * "1.200" (ponto de milhar). Devolve null quando não é número.
 */
export function numeroDigitado(texto: string): number | null {
  const limpo = texto.trim();
  const comVirgula = limpo.includes(",");
  const normalizado = comVirgula
    ? limpo.replace(/\./g, "").replace(",", ".")
    : /^-?\d{1,3}(\.\d{3})+$/.test(limpo) ? limpo.replace(/\./g, "") : limpo;
  if (!/^-?\d+(\.\d+)?$/.test(normalizado)) return null;
  return Number(normalizado);
}

/** Valor do formulário no tipo que vai para o banco; undefined = campo vazio. */
function valorParaGravar(def: DefinicaoDoCampo, valor: ValorNoFormulario | undefined): unknown {
  if (def.field_type === "boolean") return valor === true;
  if (def.field_type === "multi_select") return Array.isArray(valor) && valor.length ? valor : undefined;
  const texto = typeof valor === "string" ? valor.trim() : "";
  if (!texto) return undefined;
  if (def.field_type === "number") return numeroDigitado(texto) ?? undefined;
  return texto;
}

const igual = (a: ValorNoFormulario | undefined, b: ValorNoFormulario | undefined): boolean =>
  (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((v) => b.includes(v)) : a === b);

export interface AlteracoesDosCampos {
  /** Chaves a gravar, com o valor no tipo do campo. */
  definir: Record<string, unknown>;
  /** Chaves a tirar do registro (campo esvaziado). */
  remover: string[];
}

/**
 * O que a pessoa mudou no formulário, campo a campo. Só entra o campo cujo valor
 * é diferente do que estava gravado: valor que ninguém tocou nunca é regravado
 * nem removido, mesmo que hoje não passe na validação (opção que saiu da lista,
 * data que veio da importação em outro formato). Quem grava é o banco, mesclando
 * só estas chaves, para não apagar o que o servidor gravou no mesmo registro.
 */
export function alteracoesDosCampos(
  definicoes: readonly DefinicaoDoCampo[], customFieldsAtual: unknown, valores: ValoresDosCampos,
): AlteracoesDosCampos {
  const iniciais = valoresIniciais(definicoes, customFieldsAtual);
  const alteracoes: AlteracoesDosCampos = { definir: {}, remover: [] };
  for (const def of definicoes) {
    if (!(def.field_key in valores) || igual(valores[def.field_key], iniciais[def.field_key])) continue;
    const valor = valorParaGravar(def, valores[def.field_key]);
    if (valor === undefined) alteracoes.remover.push(def.field_key);
    else alteracoes.definir[def.field_key] = valor;
  }
  return alteracoes;
}

export const temAlteracao = (a: AlteracoesDosCampos): boolean => Object.keys(a.definir).length > 0 || a.remover.length > 0;

/**
 * Por que os campos não podem ser salvos (null = podem): número que não é
 * número, e obrigatório sem valor. Sim/não sempre tem valor. O obrigatório vale
 * também para registro antigo, criado antes de o campo existir.
 */
export function motivoDosCampos(definicoes: readonly DefinicaoDoCampo[], valores: ValoresDosCampos): string | null {
  for (const def of definicoes) {
    const valor = valores[def.field_key];
    if (def.field_type === "number" && typeof valor === "string" && valor.trim() && numeroDigitado(valor) === null) {
      return `"${def.field_label}" precisa ser um número.`;
    }
  }
  const emFalta = definicoes
    .filter((def) => def.is_required && def.field_type !== "boolean" && valorParaGravar(def, valores[def.field_key]) === undefined)
    .map((def) => def.field_label);
  return emFalta.length ? `Preencha: ${emFalta.join(", ")}.` : null;
}

const DATA_ISO = /^(\d{4})-(\d{2})-(\d{2})/;

/** Valor gravado como a pessoa lê na ficha; null quando não há o que mostrar. */
export function valorDoCampoParaExibir(def: DefinicaoDoCampo, gravado: unknown): string | null {
  if (def.field_type === "boolean") {
    if (typeof gravado !== "boolean") return null;
    return gravado ? "Sim" : "Não";
  }
  if (def.field_type === "multi_select") {
    const itens = Array.isArray(gravado) ? gravado.filter((v): v is string => typeof v === "string" && v !== "") : [];
    return itens.length ? itens.join(", ") : null;
  }
  if (def.field_type === "number") {
    return typeof gravado === "number" && Number.isFinite(gravado) ? gravado.toLocaleString("pt-BR") : null;
  }
  if (typeof gravado !== "string" || !gravado.trim()) return null;
  if (def.field_type === "date") {
    const partes = gravado.match(DATA_ISO);
    return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : gravado;
  }
  return gravado.trim();
}
