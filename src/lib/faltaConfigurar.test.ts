import { describe, expect, it } from "vitest";
import { pendenciasDeConfiguracao, type EntradaDasPendencias } from "./faltaConfigurar";

const tudoOk: EntradaDasPendencias = {
  empresaOk: true,
  checklist: { canal: { ok: true }, ia: { ok: true }, pipeline: { ok: true }, voz: { ok: true } },
  passos: ["empresa", "canal", "equipe", "email", "kit"],
  ligado: () => true,
  precisaReconectar: false,
  equipeFeita: false,
  emailFeito: false,
};

describe("pendenciasDeConfiguracao", () => {
  it("tudo pronto: lista vazia, o card some", () => {
    expect(pendenciasDeConfiguracao(tudoOk)).toEqual([]);
  });

  it("canal sem conta e etapas puladas aparecem na ordem do assistente", () => {
    const r = pendenciasDeConfiguracao({
      ...tudoOk,
      checklist: { ...tudoOk.checklist, canal: { ok: false, detalhe: "Aguardando pareamento" } },
      passos: ["pulado:equipe", "pulado:kit"],
    });
    expect(r.map((i) => i.chave)).toEqual(["canal", "equipe", "kit"]);
    expect(r[0].detalhe).toBe("Aguardando pareamento");
  });

  it("conta que caiu vira 'Precisa reconectar' mesmo com outra conectada", () => {
    const r = pendenciasDeConfiguracao({ ...tudoOk, precisaReconectar: true });
    expect(r).toHaveLength(1);
    expect(r[0].detalhe).toMatch(/Precisa reconectar/);
  });

  it("módulo desligado não cobra o item dele", () => {
    const r = pendenciasDeConfiguracao({
      ...tudoOk,
      checklist: { canal: { ok: true }, ia: { ok: false }, pipeline: { ok: true }, voz: { ok: false } },
      passos: ["pulado:email"],
      ligado: (m) => m === "ia_atendimento" || m === "atendimento_whatsapp",
    });
    expect(r.map((i) => i.chave)).toEqual(["ia"]);
  });

  it("etapa pulada deixa de cobrar quando foi feita por outra tela", () => {
    const r = pendenciasDeConfiguracao({ ...tudoOk, passos: ["pulado:equipe", "pulado:email"], equipeFeita: true, emailFeito: true });
    expect(r).toEqual([]);
  });

  it("IA só é cobrada com o WhatsApp ligado", () => {
    const r = pendenciasDeConfiguracao({
      ...tudoOk,
      checklist: { ...tudoOk.checklist, ia: { ok: false } },
      ligado: (m) => m !== "atendimento_whatsapp",
    });
    expect(r).toEqual([]);
  });

  it("empresa sem nome entra primeiro", () => {
    const r = pendenciasDeConfiguracao({ ...tudoOk, empresaOk: false, checklist: { ...tudoOk.checklist, pipeline: { ok: false } } });
    expect(r.map((i) => i.chave)).toEqual(["empresa", "pipeline"]);
  });

  it("tudo pendente sai na ordem nova do assistente", () => {
    const r = pendenciasDeConfiguracao({
      ...tudoOk,
      empresaOk: false,
      checklist: { canal: { ok: false }, ia: { ok: false }, pipeline: { ok: false }, voz: { ok: false } },
      passos: ["pulado:equipe", "pulado:email", "pulado:kit"],
    });
    expect(r.map((i) => i.chave)).toEqual(["empresa", "canal", "ia", "voz", "pipeline", "equipe", "email", "kit"]);
  });
});
