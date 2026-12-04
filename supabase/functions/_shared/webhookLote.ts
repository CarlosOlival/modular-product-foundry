// Formato do corpo do webhook de entrada: um objeto (contrato de WEBHOOKS.md)
// ou uma LISTA de objetos, que é como o TypeFlow manda o lote do cron
// (`cron-send-leads-to-webhook`, até 75 leads por POST, cada um com o `id` do
// lead). Antes a lista recebia 400 e nenhum lead entrava.

type Dados = Record<string, unknown>;

/** Teto por chamada: o TypeFlow manda 75; folga para outras soluções. */
export const MAX_ITENS_POR_LOTE = 100;

export type CorpoLido =
  | { ok: true; lista: false; itens: [Dados] }
  | { ok: true; lista: true; itens: Dados[] }
  | { ok: false; erro: string };

const ehObjeto = (v: unknown): v is Dados => !!v && typeof v === "object" && !Array.isArray(v);

export function lerCorpo(parsed: unknown): CorpoLido {
  if (ehObjeto(parsed)) return { ok: true, lista: false, itens: [parsed] };
  if (!Array.isArray(parsed)) return { ok: false, erro: "Corpo inválido: envie um objeto JSON ou uma lista de objetos." };
  if (parsed.length === 0) return { ok: false, erro: "Lista vazia: nada para processar." };
  if (parsed.length > MAX_ITENS_POR_LOTE) {
    return { ok: false, erro: `Lista com ${parsed.length} itens: o máximo por chamada é ${MAX_ITENS_POR_LOTE}.` };
  }
  if (!parsed.every(ehObjeto)) return { ok: false, erro: "Lista inválida: todo item precisa ser um objeto JSON." };
  return { ok: true, lista: true, itens: parsed };
}

/**
 * Chave de idempotência de um item.
 * - Objeto único: o header, ou o `id` do envelope (só quando há `data`), como antes.
 * - Item de lista: o header + posição, ou o `id` do próprio item (o id do lead na
 *   solução de origem), para o reenvio do mesmo lead não duplicar o contato.
 */
export function chaveDoItem(item: Dados, header: string | null, indice: number, emLista: boolean): string | null {
  const id = typeof item.id === "string" || typeof item.id === "number" ? String(item.id) : null;
  if (!emLista) return header ?? (typeof item.id === "string" && item.data ? item.id : null);
  if (header) return `${header}:${indice}`;
  return id;
}

export interface ResultadoItem {
  status: "success" | "failed" | "duplicate";
  http: number;
  resposta: Dados;
}

/** Resposta do lote. `inserted` conta novos e repetidos (já estão no CRM), que é o que o TypeFlow lê. */
export function resumoDoLote(resultados: ResultadoItem[]) {
  const inseridos = resultados.filter((r) => r.status !== "failed").length;
  return {
    ok: inseridos === resultados.length,
    total: resultados.length,
    inserted: inseridos,
    failed: resultados.length - inseridos,
    results: resultados.map((r, index) => ({ index, http_status: r.http, ...r.resposta })),
  };
}
