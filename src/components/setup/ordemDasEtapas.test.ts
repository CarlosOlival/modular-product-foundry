import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { SETUP_STEPS } from "@/hooks/useSetup";
import { etapasDoAssistente, modulosLigados } from "@/lib/modulos";

describe("ordem das etapas", () => {
  it("a lista do assistente e o filtro por módulo seguem a mesma ordem", () => {
    // O diálogo filtra SETUP_STEPS pelo que etapasDoAssistente devolve e retoma
    // pela posição em SETUP_STEPS: se as duas listas divergirem, a retomada pula etapa.
    const tudoLigado = etapasDoAssistente(modulosLigados({ voz: true, email: true }));
    expect(SETUP_STEPS.map((s) => s.key)).toEqual(tudoLigado);
  });

  it("começa em Recursos, e o canal vem logo depois da empresa", () => {
    const chaves = SETUP_STEPS.map((s) => s.key);
    expect(chaves[0]).toBe("modulos");
    expect(chaves.indexOf("canal")).toBe(chaves.indexOf("empresa") + 1);
  });
});
