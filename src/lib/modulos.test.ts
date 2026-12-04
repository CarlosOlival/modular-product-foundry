import { describe, expect, it } from "vitest";
import { alternarModulo, etapasDoAssistente, MODULOS, MODULOS_PADRAO, modulosLigados } from "./modulos";

describe("modulosLigados", () => {
  it("sem jsonb vale o padrão", () => {
    expect(modulosLigados(null)).toEqual(MODULOS_PADRAO);
    expect(modulosLigados(undefined)).toEqual(MODULOS_PADRAO);
    expect(modulosLigados("x")).toEqual(MODULOS_PADRAO);
  });

  it("chave que falta vale o padrão e chave inválida é ignorada", () => {
    const r = modulosLigados({ voz: true, email: "sim" });
    expect(r.voz).toBe(true);
    expect(r.email).toBe(MODULOS_PADRAO.email);
    expect(r.automacoes).toBe(true);
  });

  it("módulo dependente de um desligado conta como desligado", () => {
    const r = modulosLigados({ atendimento_whatsapp: false, ia_atendimento: true, canais_zernio: true });
    expect(r.ia_atendimento).toBe(false);
    expect(r.canais_zernio).toBe(false);
  });
});

describe("alternarModulo", () => {
  it("desligar o WhatsApp desliga a IA, os canais do Zernio e as campanhas", () => {
    const base = modulosLigados({ canais_zernio: true, campanhas: true });
    const r = alternarModulo(base, "atendimento_whatsapp", false);
    expect(r.atendimento_whatsapp).toBe(false);
    expect(r.ia_atendimento).toBe(false);
    expect(r.canais_zernio).toBe(false);
    expect(r.campanhas).toBe(false);
  });

  it("ligar um dependente liga o pai", () => {
    const base = modulosLigados({ atendimento_whatsapp: false });
    const r = alternarModulo(base, "ia_atendimento", true);
    expect(r.atendimento_whatsapp).toBe(true);
    expect(r.ia_atendimento).toBe(true);
  });
});

describe("etapasDoAssistente", () => {
  it("com o padrão: IA, Canal e E-mail aparecem; Voz não", () => {
    expect(etapasDoAssistente(MODULOS_PADRAO)).toEqual([
      "modulos", "empresa", "canal", "publico", "ia", "pipeline", "equipe", "email", "kit", "concluido",
    ]);
  });

  it("só o núcleo: sem IA, Canal, Voz nem E-mail", () => {
    const so = modulosLigados({ atendimento_whatsapp: false, email: false, voz: false });
    expect(etapasDoAssistente(so)).toEqual(["modulos", "empresa", "publico", "pipeline", "equipe", "kit", "concluido"]);
  });

  it("canal vem logo depois da empresa, e a voz entre a IA e o funil", () => {
    const r = etapasDoAssistente(modulosLigados({ voz: true }));
    expect(r.indexOf("canal")).toBe(r.indexOf("empresa") + 1);
    expect(r.indexOf("voz")).toBe(r.indexOf("ia") + 1);
    expect(r.indexOf("pipeline")).toBe(r.indexOf("voz") + 1);
  });

  it("nome e telefone não são etapa: vêm do cadastro e do teste do canal", () => {
    expect(etapasDoAssistente(MODULOS_PADRAO)).not.toContain("voce");
  });
});

describe("catálogo", () => {
  it("toda dependência aponta para um módulo que existe", () => {
    const chaves = new Set(MODULOS.map((m) => m.key));
    for (const m of MODULOS) if (m.dependeDe) expect(chaves.has(m.dependeDe)).toBe(true);
  });
});
