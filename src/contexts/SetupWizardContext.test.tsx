import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SetupWizardProvider, useSetupWizard } from "./SetupWizardContext";

let usuario: { id: string } | null = null;

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ isAdmin: !!usuario, user: usuario }),
}));

vi.mock("@/hooks/useSetup", () => ({
  useOrganization: () => ({ data: { setup_completed: false }, isLoading: false }),
}));

const wrapper = ({ children }: { children: ReactNode }) => <SetupWizardProvider>{children}</SetupWizardProvider>;

describe("SetupWizardProvider", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    usuario = null;
  });

  it("abre sozinho no primeiro acesso do admin com setup pendente", () => {
    usuario = { id: "admin-1" };
    const { result } = renderHook(() => useSetupWizard(), { wrapper });
    expect(result.current.aberto).toBe(true);
  });

  it("fechado pelo admin, não reabre no refresh da mesma sessão", () => {
    usuario = { id: "admin-1" };
    const primeiro = renderHook(() => useSetupWizard(), { wrapper });
    act(() => primeiro.result.current.fechar());
    primeiro.unmount();

    const depois = renderHook(() => useSetupWizard(), { wrapper });
    expect(depois.result.current.aberto).toBe(false);
  });

  it("dispensa de outra conta na mesma aba não impede a abertura", () => {
    window.sessionStorage.setItem("via:setup-dispensado", "outra-conta");
    usuario = { id: "admin-1" };
    const { result } = renderHook(() => useSetupWizard(), { wrapper });
    expect(result.current.aberto).toBe(true);
  });

  it("marca antiga da versão anterior (\"1\") não impede a abertura", () => {
    window.sessionStorage.setItem("via:setup-dispensado", "1");
    usuario = { id: "admin-1" };
    const { result } = renderHook(() => useSetupWizard(), { wrapper });
    expect(result.current.aberto).toBe(true);
  });
});
