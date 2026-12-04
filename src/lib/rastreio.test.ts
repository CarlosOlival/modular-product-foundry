import { describe, expect, it } from "vitest";
import { itensDeRastreio } from "./rastreio";

describe("itensDeRastreio", () => {
  it("lista só o rastreio que veio, na ordem da tela e com o nome que o usuário lê", () => {
    const itens = itensDeRastreio({
      gclid: "G1",
      utm_campaign: "Matrículas 2027",
      utm_source: "google",
      landing_page: "https://escola.com/matriculas",
      instagram: "ana",
    });
    expect(itens).toEqual([
      { chave: "utm_source", rotulo: "Fonte", valor: "google" },
      { chave: "utm_campaign", rotulo: "Campanha", valor: "Matrículas 2027" },
      { chave: "gclid", rotulo: "Clique do Google (gclid)", valor: "G1" },
      { chave: "landing_page", rotulo: "Página de entrada", valor: "https://escola.com/matriculas" },
    ]);
  });

  it("ignora vazio, objeto e o que não é rastreio", () => {
    expect(itensDeRastreio({ utm_source: "  ", utm_medium: { a: 1 }, fbclid: null, cpf: "123" })).toEqual([]);
    expect(itensDeRastreio(null)).toEqual([]);
    expect(itensDeRastreio("texto")).toEqual([]);
    expect(itensDeRastreio(["utm_source"])).toEqual([]);
  });

  it("aceita número e corta as pontas", () => {
    expect(itensDeRastreio({ anuncio_id: 1202003, utm_term: " implante " })).toEqual([
      { chave: "utm_term", rotulo: "Termo", valor: "implante" },
      { chave: "anuncio_id", rotulo: "Anúncio", valor: "1202003" },
    ]);
  });
});
