import { describe, expect, it } from "vitest";
import { checklistDoTexto, idDoItem, INTERVALO_DO_COACH_MS, lerChecklist, lerEstadoDoCoach, segundosParaProxima, textoDoChecklist } from "./coach";

describe("coach: estado gravado", () => {
  it("lê o estado e protege o progresso", () => {
    expect(lerEstadoDoCoach(null)).toBeNull();
    expect(lerEstadoDoCoach({ progresso: 5 })).toBeNull();
    expect(lerEstadoDoCoach({ progresso: 140, analisado_em: "2026-10-28T10:00:00Z" })?.progresso).toBe(100);
    expect(lerEstadoDoCoach({ analisado_em: "x" })?.dicas).toEqual([]);
  });
});

describe("coach: checklist do playbook", () => {
  it("texto vira itens com id do rótulo e volta a texto", () => {
    const itens = checklistDoTexto("Objetivo: combinar o tempo\nDor principal\n\n: sem rótulo");
    expect(itens).toEqual([{ id: "objetivo", label: "Objetivo", description: "combinar o tempo" }, { id: "dor_principal", label: "Dor principal" }]);
    expect(textoDoChecklist(itens)).toBe("Objetivo: combinar o tempo\nDor principal");
    expect(idDoItem("Próximo passo!")).toBe("proximo_passo");
    expect(idDoItem("")).toBe("item");
  });

  it("lê o jsonb do banco e descarta lixo", () => {
    expect(lerChecklist("x")).toEqual([]);
    expect(lerChecklist([{ id: "a", label: "A" }, { label: "B", description: "d" }, null, { id: "c" }])).toEqual([{ id: "a", label: "A" }, { id: "", label: "B", description: "d" }]);
  });
});

describe("coach: próxima análise", () => {
  it("conta os segundos a partir da última tentativa, com o intervalo pedido", () => {
    const agora = Date.parse("2026-10-28T10:00:30Z");
    expect(segundosParaProxima(null, INTERVALO_DO_COACH_MS, agora)).toBe(0);
    expect(segundosParaProxima(Date.parse("2026-10-28T10:00:00Z"), INTERVALO_DO_COACH_MS, agora)).toBe(INTERVALO_DO_COACH_MS / 1000 - 30);
    expect(segundosParaProxima(Date.parse("2026-10-28T09:00:00Z"), INTERVALO_DO_COACH_MS, agora)).toBe(0);
    expect(segundosParaProxima(Date.parse("2026-10-28T10:00:00Z"), 120_000, agora)).toBe(90);
  });

  it("estado de reserva recém-criada (sem resultado) não vira estado da tela", () => {
    expect(lerEstadoDoCoach({ analisado_em: "1970-01-01T00:00:00.000Z", analisando_em: "2026-10-28T10:00:00Z" })).toBeNull();
    expect(lerEstadoDoCoach({ analisado_em: "1970-01-01T00:00:00.000Z", checklist: [], dicas: [] })?.progresso).toBe(0);
  });
});
