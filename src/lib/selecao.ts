/**
 * Seleção múltipla de uma lista (Contatos). A seleção é um conjunto de ids; o
 * que vale para a ação em lote é só o que continua visível na lista filtrada.
 */

export function alternarNaSelecao(selecao: ReadonlySet<string>, id: string): Set<string> {
  const proxima = new Set(selecao);
  if (!proxima.delete(id)) proxima.add(id);
  return proxima;
}

/** Ids selecionados que ainda estão na lista, na ordem dela. */
export function selecaoVisivel(selecao: ReadonlySet<string>, idsDaLista: readonly string[]): string[] {
  return idsDaLista.filter((id) => selecao.has(id));
}

/** Marca a lista inteira; se já estava toda marcada, limpa. */
export function selecionarTodos(selecao: ReadonlySet<string>, idsDaLista: readonly string[]): Set<string> {
  const todos = idsDaLista.length > 0 && idsDaLista.every((id) => selecao.has(id));
  return todos ? new Set() : new Set(idsDaLista);
}

/** Estado da caixa "selecionar todos": nada, parte ("indeterminate") ou tudo. */
export function estadoDoSelecionarTodos(selecao: ReadonlySet<string>, idsDaLista: readonly string[]): boolean | "indeterminate" {
  const marcados = selecaoVisivel(selecao, idsDaLista).length;
  if (marcados === 0) return false;
  return marcados === idsDaLista.length ? true : "indeterminate";
}
