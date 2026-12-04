import { describe, expect, it } from "vitest";
import { iaRespondeNaConversa } from "./iaDaConversa";

const contas = [
  { id: "conta-ligada", ai_enabled: true, is_active: true },
  { id: "conta-sem-ia", ai_enabled: false, is_active: true },
  { id: "conta-desligada", ai_enabled: true, is_active: false },
];
const conversa = (mais: Partial<{ status: string; channel_account_id: string | null; is_demo: boolean }> = {}) => ({
  status: "ai_active", channel_account_id: "conta-ligada", ...mais,
});

describe("iaRespondeNaConversa", () => {
  it("responde quando a conversa está com a IA, a IA da empresa está ligada e o número deixa", () => {
    expect(iaRespondeNaConversa(conversa(), { iaDaEmpresaLigada: true, contas })).toBe(true);
  });

  it("IA da empresa desligada: ninguém responde sozinho, mesmo com a conversa marcada para a IA", () => {
    expect(iaRespondeNaConversa(conversa(), { iaDaEmpresaLigada: false, contas })).toBe(false);
  });

  it("número com a IA desligada ou conta desligada não responde", () => {
    expect(iaRespondeNaConversa(conversa({ channel_account_id: "conta-sem-ia" }), { iaDaEmpresaLigada: true, contas })).toBe(false);
    expect(iaRespondeNaConversa(conversa({ channel_account_id: "conta-desligada" }), { iaDaEmpresaLigada: true, contas })).toBe(false);
  });

  it("conversa antiga, sem número gravado, segue a IA da empresa", () => {
    expect(iaRespondeNaConversa(conversa({ channel_account_id: null }), { iaDaEmpresaLigada: true, contas })).toBe(true);
    expect(iaRespondeNaConversa(conversa({ channel_account_id: "conta-que-sumiu" }), { iaDaEmpresaLigada: true, contas })).toBe(true);
  });

  it("conversa de demonstração segue só a IA da empresa, como na function", () => {
    const demo = conversa({ channel_account_id: "conta-sem-ia", is_demo: true });
    expect(iaRespondeNaConversa(demo, { iaDaEmpresaLigada: true, contas })).toBe(true);
    expect(iaRespondeNaConversa(demo, { iaDaEmpresaLigada: false, contas })).toBe(false);
  });

  it("conversa assumida por pessoa ou encerrada nunca é da IA", () => {
    expect(iaRespondeNaConversa(conversa({ status: "human_takeover" }), { iaDaEmpresaLigada: true, contas })).toBe(false);
    expect(iaRespondeNaConversa(conversa({ status: "closed" }), { iaDaEmpresaLigada: true, contas })).toBe(false);
  });
});
