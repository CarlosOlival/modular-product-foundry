import { describe, expect, it } from "vitest";
import { contarLeadsPorCampanha } from "./leadsPorCampanha";

describe("contarLeadsPorCampanha", () => {
  it("conta por utm_campaign e ordena do maior para o menor", () => {
    const r = contarLeadsPorCampanha([
      { custom_fields: { utm_campaign: "Black Friday" } },
      { custom_fields: { utm_campaign: "Black Friday " } },
      { custom_fields: { utm_campaign: "Consulta grátis" } },
      { custom_fields: { channel: "whatsapp" } },
      { custom_fields: null },
      { custom_fields: "texto" },
    ]);
    expect(r).toEqual([{ campaign: "Black Friday", count: 2 }, { campaign: "Consulta grátis", count: 1 }]);
  });

  it("empate é desempatado pelo nome e a lista para em dez", () => {
    const contatos = Array.from({ length: 12 }, (_, i) => ({ custom_fields: { utm_campaign: `c${String(i).padStart(2, "0")}` } }));
    const r = contarLeadsPorCampanha(contatos);
    expect(r).toHaveLength(10);
    expect(r[0].campaign).toBe("c00");
  });

  it("sem campanha nenhuma devolve lista vazia", () => {
    expect(contarLeadsPorCampanha([{ custom_fields: {} }])).toEqual([]);
  });
});
