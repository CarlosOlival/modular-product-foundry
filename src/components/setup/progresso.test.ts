import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { marcasDoProgresso, percentualPronto } from "./progresso";

const ETAPAS = ["modulos", "empresa", "canal", "publico", "concluido"];

describe("percentualPronto", () => {
  it("começa acima de zero: a conta criada já conta", () => {
    expect(percentualPronto(ETAPAS, [])).toBe(20);
  });

  it("etapa pulada não conta como feita", () => {
    expect(percentualPronto(ETAPAS, ["modulos", "pulado:canal"])).toBe(40);
  });

  it("tudo feito é 100%, e 'Pronto' não entra na conta", () => {
    expect(percentualPronto(ETAPAS, ["modulos", "empresa", "canal", "publico"])).toBe(100);
  });

  it("chave antiga fora da lista (voce) é ignorada", () => {
    expect(percentualPronto(ETAPAS, ["voce"])).toBe(20);
  });
});

describe("marcasDoProgresso", () => {
  it("separa feitas de puladas", () => {
    const { feitas, puladas } = marcasDoProgresso(["empresa", "pulado:canal"]);
    expect([...feitas]).toEqual(["empresa"]);
    expect([...puladas]).toEqual(["canal"]);
  });
});
