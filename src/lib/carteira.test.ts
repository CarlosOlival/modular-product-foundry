import { describe, expect, it } from "vitest";
import { carteiraRestrita } from "./carteira";

describe("carteiraRestrita", () => {
  it("vendedor membro vê só a carteira dele", () => {
    expect(carteiraRestrita("member", "agente")).toBe(true);
  });

  it("membro sem função no CRM conta como vendedor", () => {
    expect(carteiraRestrita("member", null)).toBe(true);
    expect(carteiraRestrita("member", undefined)).toBe(true);
  });

  it("admin vê tudo, mesmo com função de vendedor", () => {
    expect(carteiraRestrita("admin", "agente")).toBe(false);
  });

  it("gerente e diretor veem tudo", () => {
    expect(carteiraRestrita("member", "gerente")).toBe(false);
    expect(carteiraRestrita("member", "diretor")).toBe(false);
  });
});
