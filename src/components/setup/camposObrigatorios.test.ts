import { describe, expect, it } from "vitest";
import { avisoDoQueFalta, faltandoEmpresa, faltandoPublico } from "./camposObrigatorios";

const empresaCompleta = {
  name: "Clínica Sorriso",
  business_sector: "saude",
  business_description: "Tratamentos odontológicos para famílias",
  main_problem_solved: "Medo de dentista",
};

describe("faltandoEmpresa", () => {
  it("formulário completo: nada falta", () => {
    expect(faltandoEmpresa(empresaCompleta)).toEqual([]);
  });

  it("lista cada campo vazio, ignorando espaços", () => {
    expect(faltandoEmpresa({ name: "  ", business_sector: "", business_description: "", main_problem_solved: "" })).toEqual([
      "nome da empresa", "setor de atuação", "o que a empresa vende e para quem", "o problema que você resolve",
    ]);
  });

  it("texto acima do limite também impede de avançar", () => {
    expect(faltandoEmpresa({ ...empresaCompleta, business_description: "x".repeat(301) }))
      .toEqual(["o que a empresa vende em até 300 caracteres"]);
  });
});

describe("faltandoPublico", () => {
  it("exige público e tom", () => {
    expect(faltandoPublico({ target_audience: "", brand_tone: "" })).toEqual(["para quem você vende", "como sua empresa se comunica"]);
    expect(faltandoPublico({ target_audience: "Donos de clínica", brand_tone: "profissional" })).toEqual([]);
  });
});

describe("avisoDoQueFalta", () => {
  it("sem pendência, sem aviso", () => {
    expect(avisoDoQueFalta([])).toBeNull();
  });

  it("um item e vários itens", () => {
    expect(avisoDoQueFalta(["nome da empresa"])).toBe("Para avançar, preencha: nome da empresa.");
    expect(avisoDoQueFalta(["a", "b", "c"])).toBe("Para avançar, preencha: a, b e c.");
  });
});
