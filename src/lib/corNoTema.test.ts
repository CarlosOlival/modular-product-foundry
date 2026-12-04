import { describe, expect, it } from "vitest";
import { brilho, corLegivelNoEscuro } from "./corNoTema";

describe("corLegivelNoEscuro", () => {
  it("clareia o navy padrão, que some no fundo escuro", () => {
    const ajustada = corLegivelNoEscuro("#0A1F3B");
    expect(ajustada).not.toBe("#0A1F3B");
    expect(brilho(ajustada)!).toBeGreaterThan(brilho("#0A1F3B")! * 3);
  });

  it("mantém cores que já aparecem no escuro", () => {
    expect(corLegivelNoEscuro("#98A2B3")).toBe("#98A2B3");
    expect(corLegivelNoEscuro("#667085")).toBe("#667085");
  });

  it("devolve como veio o que não é hex de 6 dígitos", () => {
    expect(corLegivelNoEscuro("navy")).toBe("navy");
    expect(corLegivelNoEscuro("#fff")).toBe("#fff");
  });
});
