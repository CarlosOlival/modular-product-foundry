// subido-feed · núcleo (kit SUBIDO AI). Lógica pura do protocolo subido-feed v1: chave, cursor, paginação,
// máscara de telefone e respostas. Não depende de Deno nem do Supabase — quem fala com o banco é o
// FeedStore que index.ts entrega. Este arquivo é copiado igual em cada solução; não edite aqui o que é
// da solução (conjuntos, tabela de configuração): isso mora em index.ts.

export const KIT_VERSION = "1.1";
export const PROTOCOL = { protocol: "subido-feed", version: 1 } as const;

export type ColumnType = "text" | "number" | "currency" | "date" | "boolean";
export type Row = Record<string, unknown>;

export interface DatasetDef {
  /** Id estável (snake_case). Trocar quebra quem já conectou. */
  id: string;
  label: string;
  description: string;
  /** Tabela de origem. */
  table: string;
  /** Coluna crescente da tabela (updated_at, ou created_at quando não houver). Precisa ser NOT NULL. */
  cursor: string;
  /** Colunas lidas da tabela (select do PostgREST). Precisa incluir id e a coluna de cursor. */
  select: string;
  /** Várias empresas: coluna da tabela que diz a empresa (org_id). Obrigatória nesse modo. */
  tenantColumn?: string;
  /** O que sai, coluna a coluna. Nome em português, snake_case, estável. Toda linha tem "id". */
  columns: { name: string; type: ColumnType }[];
  /**
   * Troca de id por nome: { <chave em LOOKUPS>: <coluna da linha com o id> } (uma ou várias colunas).
   * Ex.: { etapas: "stage_id", pessoas: ["owner_id", "created_by"] }. O map recebe os nomes em l.<chave>.
   */
  lookups?: Record<string, string | string[]>;
  /**
   * Comece em 1. Suba (2, 3...) quando mudar VALORES sem mudar a forma — passou a mascarar um campo, trocou
   * um mapeamento: o My Dashboard recarrega todas as linhas e o valor antigo some de lá.
   */
  revision?: number;
  /** Linha da tabela → linha do feed (só as colunas declaradas). */
  map: (row: Row, lookups: Record<string, Map<string, string>>) => Row;
}

export interface Solution {
  id: string;
  name: string;
}

/** Resultado de conferir a chave recebida. org = empresa da chave (null numa instalação de uma empresa só). */
export type Access =
  | { state: "off" }
  | { state: "invalid" }
  | { state: "error"; detail: unknown }
  | { state: "ok"; org: string | null };

export interface FeedStore {
  /** Multiempresa = toda consulta filtra pela empresa da chave. */
  multiTenant: boolean;
  verify(providedHash: string): Promise<Access>;
  page(
    def: DatasetDef,
    opts: { after: Cursor | null; limit: number; org: string | null },
  ): Promise<{ rows: Row[] } | { error: unknown }>;
  /** Nomes só dos ids que aparecem nas linhas da página (sem varrer a tabela inteira). Erro: lança. */
  lookups(
    def: DatasetDef,
    org: string | null,
    rows: Row[],
  ): Promise<Record<string, Map<string, string>>>;
}

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-api-key, x-client-info, apikey, content-type",
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

export async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Comparação em tempo constante (não vaza, pelo tempo de resposta, quantos caracteres batem). */
export function sameToken(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/** Chave em "Authorization: Bearer <chave>" ou em "x-api-key". */
export function readKey(headers: Headers): string {
  return (
    (headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim() ||
    (headers.get("x-api-key") ?? "").trim()
  );
}

/**
 * Até 999: o feed pede limit+1 para saber se há mais, e o Supabase devolve no máximo 1000 linhas por consulta
 * (max_rows). Com 1000, has_more sairia sempre false e o cliente pararia na primeira página.
 */
export function parseLimit(raw: string | null): number {
  const n = Math.floor(Number(raw));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 999) : 500;
}

/** Nome pelo id (uuid, número ou texto); sem nome → null. */
export function nameOf(names: Map<string, string> | undefined, id: unknown): string | null {
  if (id === null || id === undefined || id === "") return null;
  return names?.get(String(id)) ?? null;
}

/** Ids distintos que as linhas trazem nas colunas indicadas (para buscar só esses nomes). */
export function idsIn(rows: Row[], fields: string | string[]): string[] {
  const out = new Set<string>();
  for (const r of rows)
    for (const f of Array.isArray(fields) ? fields : [fields]) {
      const v = r[f];
      if (v !== null && v !== undefined && v !== "") out.add(String(v));
    }
  return [...out];
}

// ---------- cursor ----------

export interface Cursor {
  t: string;
  id: string;
}

const STAMP = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?)?(Z|[+-]\d{2}(:?\d{2})?)?$/;
// uuid, número ou texto simples: nada de aspas, vírgula, parêntese ou espaço (iriam para o filtro)
const ID = /^[A-Za-z0-9_-]{1,128}$/;

/** Cursor opaco "<valor da coluna de cursor>|<id>". Inválido → null. */
export function readCursor(raw: string | null): Cursor | null {
  if (!raw) return null;
  const i = raw.lastIndexOf("|");
  if (i <= 0) return null;
  const t = raw.slice(0, i);
  const id = raw.slice(i + 1);
  if (!STAMP.test(t) || !ID.test(id)) return null;
  return { t, id };
}

export function makeCursor(t: unknown, id: unknown): string | null {
  if (t === null || t === undefined || id === null || id === undefined) return null;
  const raw = `${String(t)}|${String(id)}`;
  return readCursor(raw) ? raw : null;
}

/**
 * Filtro PostgREST para (cursor, id) > (t, id). Os valores vão entre aspas: o "+" do fuso não vira espaço e
 * id de texto não quebra o filtro. Só recebe cursor já validado por readCursor.
 */
export function cursorFilter(column: string, c: Cursor): string {
  return `${column}.gt."${c.t}",and(${column}.eq."${c.t}",id.gt."${c.id}")`;
}

// ---------- privacidade ----------

const PHONE = /\+?\d[\d\s().-]{6,}\d/g;
const digits = (t: string) => t.replace(/\D/g, "");

/** Telefone dentro de texto livre (nome, título) vira "tel. final 1234"; texto que é só telefone vira "Lead final 1234". */
export function maskPhones(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const text = value.trim();
  if (/^\+?\d[\d\s().-]*\d$/.test(text) && digits(text).length >= 8)
    return `Lead final ${digits(text).slice(-4)}`;
  return value.replace(PHONE, (m) =>
    digits(m).length >= 8 ? `tel. final ${digits(m).slice(-4)}` : m,
  );
}

// Palavra inteira dentro do nome snake_case: barra "telefone_lead" e "email", não "tokens_ia" nem "whatsapp_business".
// TEXTO_LIVRE só vale para colunas de texto que TERMINAM na palavra: barra "ultima_mensagem" (o conteúdo), não
// "ultima_mensagem_em" (data) nem "total_mensagens" (número).
const TEXTO_LIVRE =
  /(^|_)(mensagem|mensagens|texto|observacao|observacoes|obs|notas|comentario|comentarios|anotacao|anotacoes|transcricao|resumo_conversa)$/;
const FORBIDDEN =
  /(^|_)(telefone|fone|phone|celular|email|e_mail|cpf|cnpj|rg|documento|endereco|senha|password|token|secret|segredo|api_key|chave_api|conteudo|texto_mensagem|mensagem_texto)(_|$)/;

// ---------- manifesto ----------

export function manifest(solution: Solution, datasets: DatasetDef[]) {
  return {
    ...PROTOCOL,
    kit: KIT_VERSION,
    solution,
    datasets: datasets.map((d) => ({
      id: d.id,
      label: d.label,
      description: d.description,
      key: "id",
      cursor: d.columns.some((c) => c.name === "atualizado_em") ? "atualizado_em" : "criado_em",
      revision: d.revision ?? 1,
      columns: d.columns,
    })),
  };
}

/** Erros de configuração que o agente deve corrigir antes de publicar. Lista vazia = pronto. */
export function checkConfig(
  solution: Solution,
  datasets: DatasetDef[],
  multiTenant: boolean,
): string[] {
  const out: string[] = [];
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(solution.id))
    out.push(`solution.id "${solution.id}" precisa ser curto, minúsculo e com hífens.`);
  const ids = new Set<string>();
  for (const d of datasets) {
    if (ids.has(d.id)) out.push(`conjunto "${d.id}" repetido.`);
    ids.add(d.id);
    if (!/^[a-z0-9_]+$/.test(d.id)) out.push(`conjunto "${d.id}": id em snake_case.`);
    const names = d.columns.map((c) => c.name);
    if (!names.includes("id")) out.push(`conjunto "${d.id}": falta a coluna "id".`);
    if (!names.includes("atualizado_em") && !names.includes("criado_em"))
      out.push(`conjunto "${d.id}": falta "atualizado_em" ou "criado_em" (cursor).`);
    if (new Set(names).size !== names.length) out.push(`conjunto "${d.id}": coluna repetida.`);
    for (const n of names)
      if (!/^[a-z][a-z0-9_]*$/.test(n))
        out.push(`conjunto "${d.id}": coluna "${n}" fora de snake_case.`);
    const forbidden = d.columns
      .filter((c) => FORBIDDEN.test(c.name) || (c.type === "text" && TEXTO_LIVRE.test(c.name)))
      .map((c) => c.name);
    if (forbidden.length)
      out.push(`conjunto "${d.id}": coluna proibida (${forbidden.join(", ")}).`);
    const select = d.select.split(",").map((s) => s.trim());
    if (!select.includes("id")) out.push(`conjunto "${d.id}": o select precisa ler "id".`);
    if (!select.includes(d.cursor))
      out.push(`conjunto "${d.id}": o select precisa ler "${d.cursor}".`);
    if (multiTenant && !d.tenantColumn)
      out.push(`conjunto "${d.id}": multiempresa exige tenantColumn (a coluna da empresa).`);
    if (multiTenant && d.tenantColumn && !select.includes(d.tenantColumn))
      out.push(`conjunto "${d.id}": o select precisa ler "${d.tenantColumn}".`);
    for (const [key, fields] of Object.entries(d.lookups ?? {}))
      for (const f of Array.isArray(fields) ? fields : [fields])
        if (!select.includes(f))
          out.push(`conjunto "${d.id}": o select precisa ler "${f}" (lookup ${key}).`);
    if (d.revision !== undefined && (!Number.isInteger(d.revision) || d.revision < 1))
      out.push(`conjunto "${d.id}": revision é um inteiro a partir de 1.`);
  }
  return out;
}

// ---------- requisição ----------

export async function handle(
  req: Request,
  cfg: {
    solution: Solution;
    datasets: DatasetDef[];
    store: FeedStore;
    /** Problemas de configuração que só index.ts enxerga (ex.: lookup sem entrada em LOOKUPS). */
    problems?: string[];
  },
): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "GET") return json({ error: "Use GET." }, 405);

  // configuração errada não sai para o ar meio funcionando
  const problems = [
    ...checkConfig(cfg.solution, cfg.datasets, cfg.store.multiTenant),
    ...(cfg.problems ?? []),
  ];
  if (problems.length) {
    console.error("subido-feed: configuração inválida", problems);
    return json({ error: "Feed mal configurado. Veja os logs da função." }, 500);
  }

  const provided = readKey(req.headers);
  const access = await cfg.store.verify(provided ? await sha256(provided) : "");
  // erro ao ler a chave não é "desligado": a pessoa acharia que precisa gerar outro código
  if (access.state === "error") {
    console.error("subido-feed: erro ao conferir a chave", access.detail);
    return json({ error: "Não foi possível conferir a chave agora." }, 500);
  }
  if (access.state === "off")
    return json(
      {
        error:
          "O feed SUBIDO AI não está ligado. Gere o código em Configurações › Integrações › SUBIDO AI.",
      },
      403,
    );
  if (access.state === "invalid" || !provided) return json({ error: "Chave inválida." }, 401);
  if (cfg.store.multiTenant && !access.org) return json({ error: "Chave inválida." }, 401);

  const url = new URL(req.url);
  const datasetId = url.searchParams.get("dataset");
  if (!datasetId) return json(manifest(cfg.solution, cfg.datasets));

  const def = cfg.datasets.find((d) => d.id === datasetId);
  if (!def) return json({ error: `Conjunto de dados desconhecido: ${datasetId}` }, 404);

  const rawCursor = url.searchParams.get("cursor");
  const after = readCursor(rawCursor);
  if (rawCursor && !after) return json({ error: "Cursor inválido." }, 400);
  const limit = parseLimit(url.searchParams.get("limit"));

  const result = await cfg.store.page(def, { after, limit: limit + 1, org: access.org });
  if ("error" in result) {
    console.error("subido-feed", def.id, result.error);
    return json({ error: "Não foi possível ler os dados agora." }, 500);
  }
  const page = result.rows.slice(0, limit);
  const last = page[page.length - 1];
  const next = last ? makeCursor(last[def.cursor], last.id) : rawCursor;
  // sem cursor na última linha o cliente pediria a mesma página para sempre: melhor falhar claro
  if (last && !next) {
    console.error("subido-feed", def.id, "linha sem valor de cursor ou id", def.cursor, last.id);
    return json({ error: "Não foi possível ler os dados agora." }, 500);
  }
  const declared = new Set(def.columns.map((c) => c.name));
  try {
    const lookups = page.length ? await cfg.store.lookups(def, access.org, page) : {};
    return json({
      ...PROTOCOL,
      dataset: def.id,
      rows: page.map((r) => {
        // só sai o que foi declarado: um campo a mais no map não vaza por engano
        const mapped = def.map(r, lookups);
        return Object.fromEntries(Object.entries(mapped).filter(([k]) => declared.has(k)));
      }),
      next_cursor: next,
      has_more: result.rows.length > limit,
    });
  } catch (err) {
    console.error("subido-feed", def.id, err);
    return json({ error: "Não foi possível ler os dados agora." }, 500);
  }
}
