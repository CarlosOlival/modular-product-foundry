import { describe, expect, it } from "vitest";
import { alternarNaSelecao, estadoDoSelecionarTodos, selecaoVisivel, selecionarTodos } from "./selecao";

describe("seleção múltipla", () => {
  it("alternar marca e desmarca sem mexer no conjunto original", () => {
    const antes = new Set(["a"]);
    expect([...alternarNaSelecao(antes, "b")]).toEqual(["a", "b"]);
    expect([...alternarNaSelecao(antes, "a")]).toEqual([]);
    expect([...antes]).toEqual(["a"]);
  });

  it("só conta o que ainda está na lista: item que saiu pelo filtro não é alvo da ação", () => {
    expect(selecaoVisivel(new Set(["a", "b", "sumiu"]), ["a", "b", "c"])).toEqual(["a", "b"]);
  });

  it("selecionar todos marca a lista visível; com tudo marcado, limpa", () => {
    expect([...selecionarTodos(new Set(["a"]), ["a", "b"])]).toEqual(["a", "b"]);
    expect([...selecionarTodos(new Set(["a", "b"]), ["a", "b"])]).toEqual([]);
    expect([...selecionarTodos(new Set(), [])]).toEqual([]);
  });

  it("a caixa do cabeçalho mostra nada, parte ou tudo", () => {
    expect(estadoDoSelecionarTodos(new Set(), ["a", "b"])).toBe(false);
    expect(estadoDoSelecionarTodos(new Set(["a"]), ["a", "b"])).toBe("indeterminate");
    expect(estadoDoSelecionarTodos(new Set(["a", "b"]), ["a", "b"])).toBe(true);
    expect(estadoDoSelecionarTodos(new Set(["x"]), [])).toBe(false);
  });
});
