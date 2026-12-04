// Peças puras das listagens da API pública (api/rotas.ts): paginação por offset
// com next_offset, leitura de `updated_since`/`created_since` e a etapa e o funil
// de cada negócio montados a partir de duas buscas em lote (sem uma consulta por
// negócio). Testado em apiLista_test.ts.

/** Teto de itens por página. Era 100; o backfill do Gestor de Tráfego pede 200. */
export const LIMITE_LISTA = 200;
export const LIMITE_PADRAO = 50;

export type Leitura<T> = { ok: true; valor: T } | { ok: false; erro: string };

export function lerLimite(bruto: string | null): number {
  return Math.min(LIMITE_LISTA, Math.max(1, Number(bruto ?? LIMITE_PADRAO) || LIMITE_PADRAO));
}

/** `offset` inteiro ≥ 0; ausente vale 0. Texto, negativo ou fração é erro, não 0 silencioso. */
export function lerOffset(bruto: string | null): Leitura<number> {
  if (bruto === null || bruto.trim() === "") return { ok: true, valor: 0 };
  const n = Number(bruto);
  if (!Number.isSafeInteger(n) || n < 0) return { ok: false, erro: "offset deve ser um inteiro maior ou igual a 0." };
  return { ok: true, valor: n };
}

/**
 * Data ISO 8601 de `updated_since`/`created_since`, devolvida normalizada em UTC.
 * Exige ao menos AAAA-MM-DD: `Date.parse("1")` aceitaria e voltaria ao ano 2001.
 */
export function lerDesde(nome: string, bruto: string | null): Leitura<string | null> {
  if (bruto === null || bruto.trim() === "") return { ok: true, valor: null };
  const t = bruto.trim();
  const ms = /^\d{4}-\d{2}-\d{2}/.test(t) ? Date.parse(t) : NaN;
  if (Number.isNaN(ms)) return { ok: false, erro: `${nome} deve ser uma data ISO 8601, ex.: 2026-10-01T00:00:00Z.` };
  return { ok: true, valor: new Date(ms).toISOString() };
}

/**
 * A consulta pede `limite + 1` linhas a partir do offset: se veio a linha extra,
 * há próxima página. Assim o fim é exato (sem a página vazia de "veio cheia,
 * talvez tenha mais") e sem count, que custaria uma varredura a cada página.
 */
export function fatiarPagina<T>(linhas: T[], limite: number, offset: number): { itens: T[]; next_offset: number | null } {
  const temMais = linhas.length > limite;
  return { itens: temMais ? linhas.slice(0, limite) : linhas, next_offset: temMais ? offset + limite : null };
}

/** Id de anúncio aceito no filtro `?ad_id=`: os ids da Meta, Google e TikTok cabem aqui. */
const ID_DE_ANUNCIO = /^[A-Za-z0-9_.:-]{1,100}$/;

export function lerIdDeAnuncio(bruto: string | null): Leitura<string | null> {
  if (bruto === null || bruto.trim() === "") return { ok: true, valor: null };
  const t = bruto.trim();
  return ID_DE_ANUNCIO.test(t) ? { ok: true, valor: t } : { ok: false, erro: "ad_id inválido: use só letras, números, _ . : -" };
}

export interface EtapaLida { id: string; name: string; pipeline_id: string | null; win_probability: number | null }
export interface FunilLido { id: string; name: string }

export interface EtapaDoNegocio { id: string; name: string; win_probability: number | null }

/**
 * Cada negócio ganha `stage {id, name, win_probability}` e `pipeline {id, name}`,
 * no mesmo formato do webhook (webhook_negocio_json). Negócio sem etapa, ou com
 * etapa que sumiu, fica com os dois null.
 */
export function comEtapaEFunil<T extends { stage_id: string | null }>(
  negocios: T[], etapas: EtapaLida[], funis: FunilLido[],
): (T & { stage: EtapaDoNegocio | null; pipeline: FunilLido | null })[] {
  const etapaPorId = new Map(etapas.map((e) => [e.id, e]));
  const funilPorId = new Map(funis.map((f) => [f.id, f]));
  return negocios.map((n) => {
    const e = n.stage_id ? etapaPorId.get(n.stage_id) : undefined;
    const f = e?.pipeline_id ? funilPorId.get(e.pipeline_id) : undefined;
    return {
      ...n,
      stage: e ? { id: e.id, name: e.name, win_probability: e.win_probability } : null,
      pipeline: f ? { id: f.id, name: f.name } : null,
    };
  });
}

/** Ids distintos e não nulos, para o `in` das buscas em lote. */
export function idsDistintos(valores: (string | null | undefined)[]): string[] {
  return [...new Set(valores.filter((v): v is string => !!v))];
}

// ---------------------------------------------------------------------------
// Busca por texto (GET /contacts?q=) sem abrir o filtro OR do PostgREST.
// ---------------------------------------------------------------------------

/** Escapa `%`, `_` e `\` para o LIKE do Postgres: o termo vale como texto literal. */
export function padraoLikeExato(termo: string): string {
  return termo.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/**
 * Valor citado para dentro de um filtro `or=(...)` do PostgREST: entre aspas duplas,
 * com `\` e `"` escapados. Assim vírgula, parêntese e ponto do termo não viram
 * condição nova (antes, `q=x),or(id.not.is.null` alargava a busca da organização).
 */
export function citarParaPostgrest(valor: string): string {
  const escapado = valor.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
  return `"${escapado}"`;
}

const COLUNAS_BUSCA_CONTATO = ["first_name", "last_name", "email"] as const;

/** Filtro OR de `q` em nome, sobrenome e e-mail, com o termo literal e citado. */
export function filtroDeBuscaPorTexto(termo: string): string {
  const padrao = citarParaPostgrest(`%${padraoLikeExato(termo)}%`);
  return COLUNAS_BUSCA_CONTATO.map((c) => `${c}.ilike.${padrao}`).join(",");
}
