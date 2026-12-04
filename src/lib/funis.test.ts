import { describe, expect, it } from "vitest";
import { agruparEtapasPorFunil, etapaDoFormulario, funilAtivo, negociosDoFunil, validarNomeFunil } from "@/lib/funis";

const funis = [
  { id: "vendas", name: "Vendas", is_default: true },
  { id: "pos", name: "Pós-venda", is_default: false },
];

describe("funilAtivo", () => {
  it("mantém o funil que a pessoa deixou aberto", () => {
    expect(funilAtivo(funis, "pos")).toBe("pos");
  });

  it("volta para o padrão quando o funil salvo não existe mais", () => {
    expect(funilAtivo(funis, "apagado")).toBe("vendas");
    expect(funilAtivo(funis, null)).toBe("vendas");
  });

  it("sem padrão marcado usa o primeiro; sem funil nenhum, null", () => {
    expect(funilAtivo([{ id: "a", name: "A", is_default: false }], null)).toBe("a");
    expect(funilAtivo([], "pos")).toBeNull();
  });
});

describe("negociosDoFunil", () => {
  const deals = [
    { id: "1", stage: { pipeline_id: "vendas" } },
    { id: "2", stage: { pipeline_id: "pos" } },
    { id: "3", stage: null },
  ];

  it("separa os negócios pelo funil da etapa", () => {
    expect(negociosDoFunil(deals, "pos", "vendas").map((d) => d.id)).toEqual(["2"]);
  });

  it("negócio sem etapa aparece no funil padrão, para não sumir da lista", () => {
    expect(negociosDoFunil(deals, "vendas", "vendas").map((d) => d.id)).toEqual(["1", "3"]);
  });

  it("sem funil escolhido devolve tudo", () => {
    expect(negociosDoFunil(deals, null, null)).toHaveLength(3);
  });
});

describe("etapaDoFormulario", () => {
  const doFunilB = [{ id: "b0" }, { id: "b1" }];

  it("mantém a etapa escolhida quando ela é do funil mostrado", () => {
    expect(etapaDoFormulario("b1", doFunilB, false)).toBe("b1");
  });

  it("etapa de outro funil nunca é gravada: cai na primeira do funil mostrado", () => {
    expect(etapaDoFormulario("a0", doFunilB, false)).toBe("b0");
    expect(etapaDoFormulario(null, doFunilB, false)).toBe("b0");
  });

  it("etapas ainda carregando ou funil sem etapa: sem etapa, para o formulário barrar", () => {
    expect(etapaDoFormulario("a0", [], false)).toBeNull();
  });

  it("edição sem troca de funil preserva a etapa do negócio, até vazia", () => {
    expect(etapaDoFormulario(null, doFunilB, true)).toBeNull();
    expect(etapaDoFormulario("b1", [], true)).toBe("b1");
  });
});

describe("validarNomeFunil", () => {
  it("aceita nome novo e recusa vazio ou repetido", () => {
    expect(validarNomeFunil("Renovação", ["Vendas"])).toBeNull();
    expect(validarNomeFunil("  ", ["Vendas"])).toMatch(/nome/i);
    expect(validarNomeFunil(" vendas", ["Vendas"])).toMatch(/já existe/i);
  });
});

describe("agruparEtapasPorFunil", () => {
  const funis = [
    { id: "f1", name: "Principal", is_default: true },
    { id: "f2", name: "Closer", is_default: false },
    { id: "f3", name: "Vazio", is_default: false },
  ];
  const etapas = [
    { id: "e3", pipeline_id: "f2", order: 0 },
    { id: "e2", pipeline_id: "f1", order: 1 },
    { id: "e1", pipeline_id: "f1", order: 0 },
    { id: "orfa", pipeline_id: "apagado", order: 0 },
  ];

  it("devolve um grupo por funil, na ordem dos funis, com as etapas em ordem", () => {
    const grupos = agruparEtapasPorFunil(funis, etapas);
    expect(grupos.map((g) => g.funil.name)).toEqual(["Principal", "Closer"]);
    expect(grupos[0].etapas.map((e) => e.id)).toEqual(["e1", "e2"]);
    expect(grupos[1].etapas.map((e) => e.id)).toEqual(["e3"]);
  });

  it("deixa de fora funil sem etapa e etapa de funil que não existe", () => {
    const ids = agruparEtapasPorFunil(funis, etapas).flatMap((g) => g.etapas.map((e) => e.id));
    expect(ids).not.toContain("orfa");
    expect(agruparEtapasPorFunil(funis, etapas).some((g) => g.funil.id === "f3")).toBe(false);
  });

  it("não altera a lista recebida", () => {
    const copia = [...etapas];
    agruparEtapasPorFunil(funis, etapas);
    expect(etapas).toEqual(copia);
  });
});
