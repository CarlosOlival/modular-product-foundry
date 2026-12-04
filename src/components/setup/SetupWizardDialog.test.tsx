import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/components/brand/subido-logo", () => ({ SubidoLogo: () => <span>subido</span> }));
vi.mock("@/contexts/SetupWizardContext", () => ({
  useSetupWizard: () => ({ aberto: true, etapaUnica: null, fechar: vi.fn() }),
}));

const estado = vi.hoisted(() => ({ passos: [] as string[], etapaSalva: "canal" }));
vi.mock("@/hooks/useSetup", async (original) => ({
  ...(await original<typeof import("@/hooks/useSetup")>()),
  useOrganization: () => ({ data: { modulos: null }, isLoading: false }),
  useSetupProgress: () => ({ data: { current_step: estado.etapaSalva, completed_steps: estado.passos }, isLoading: false }),
}));

// As etapas têm teste e e2e próprios: aqui só importa a moldura.
const { stub } = vi.hoisted(() => ({ stub: (nome: string) => () => nome }));
vi.mock("@/components/setup/StepModulos", () => ({ StepModulos: stub("modulos") }));
vi.mock("@/components/setup/StepEmpresa", () => ({ StepEmpresa: stub("empresa") }));
vi.mock("@/components/setup/StepCanal", () => ({ StepCanal: stub("conteudo do canal") }));
vi.mock("@/components/setup/StepPublico", () => ({ StepPublico: stub("publico") }));
vi.mock("@/components/setup/StepIA", () => ({ StepIA: stub("ia") }));
vi.mock("@/components/setup/StepVoz", () => ({ StepVoz: stub("voz") }));
vi.mock("@/components/setup/StepPipeline", () => ({ StepPipeline: stub("pipeline") }));
vi.mock("@/components/setup/StepEquipe", () => ({ StepEquipe: stub("equipe") }));
vi.mock("@/components/setup/StepEmail", () => ({ StepEmail: stub("email") }));
vi.mock("@/components/setup/StepKit", () => ({ StepKit: stub("kit") }));
vi.mock("@/components/setup/StepConcluido", () => ({ StepConcluido: stub("concluido") }));

import { SetupWizardDialog } from "./SetupWizardDialog";

describe("SetupWizardDialog", () => {
  it("painel com os passos na ordem nova, sem 'Sobre você'", () => {
    estado.passos = ["modulos", "empresa"];
    render(<SetupWizardDialog />);
    const rail = screen.getByTestId("setup-rail");
    const rotulos = within(rail).getAllByRole("button").filter((b) => b.dataset.testid?.startsWith("setup-rail-"));
    expect(rotulos.map((b) => b.dataset.testid)).toEqual([
      "setup-rail-modulos", "setup-rail-empresa", "setup-rail-canal", "setup-rail-publico", "setup-rail-ia",
      "setup-rail-pipeline", "setup-rail-equipe", "setup-rail-email", "setup-rail-kit", "setup-rail-concluido",
    ]);
    expect(within(rail).queryByText("Você")).toBeNull();
  });

  it("abre na etapa salva, marca a atual e mostra a conta acima de zero", () => {
    estado.passos = ["modulos", "empresa"];
    estado.etapaSalva = "canal";
    render(<SetupWizardDialog />);
    expect(screen.getByTestId("setup-step-canal")).toHaveTextContent("conteudo do canal");
    expect(screen.getByTestId("setup-rail-canal")).toHaveAttribute("aria-current", "step");
    // 9 etapas contáveis + a conta criada: (2 + 1) / 10.
    expect(screen.getByTestId("setup-pct")).toHaveTextContent("30% pronta");
    expect(screen.getByText(/Passo 3 de 10 · Essencial para atender/)).toBeInTheDocument();
  });

  it("chave antiga 'voce' salva cai na primeira etapa", () => {
    estado.passos = [];
    estado.etapaSalva = "voce";
    render(<SetupWizardDialog />);
    expect(screen.getByTestId("setup-step-modulos")).toBeInTheDocument();
    expect(screen.getByTestId("setup-pct")).toHaveTextContent("10% pronta");
  });
});
