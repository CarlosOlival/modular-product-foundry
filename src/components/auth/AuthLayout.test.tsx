import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AuthLayout } from "./AuthLayout";

const primeiroAcesso = vi.hoisted(() => ({ valor: false }));

vi.mock("@/hooks/usePrimeiroAcesso", () => ({
  usePrimeiroAcesso: () => ({ primeiroAcesso: primeiroAcesso.valor, carregando: false }),
}));
vi.mock("./LoginForm", () => ({ LoginForm: () => <div>form de login</div> }));
vi.mock("./SignupForm", () => ({
  SignupForm: ({ primeiroAcesso: p }: { primeiroAcesso?: boolean }) => (
    <div>{p ? "form de administrador" : "form de cadastro"}</div>
  ),
}));
// O palco é decorativo e usa Web Animations, que o jsdom não tem.
vi.mock("./LoginStage", () => ({ LoginStage: () => <div data-testid="palco" /> }));

describe("tela de /auth", () => {
  it("instância nova abre em criar administrador", () => {
    primeiroAcesso.valor = true;
    render(<AuthLayout />);

    expect(screen.getByTestId("auth-primeiro-acesso")).toBeInTheDocument();
    expect(screen.getByText("Primeiro acesso")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Configure a sua instalação." })).toBeInTheDocument();
    // A aba de cadastro entra selecionada e o formulário mostrado é o de administrador.
    expect(screen.getByRole("tab", { name: "Criar administrador" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Entrar" })).toHaveAttribute("aria-selected", "false");
    expect(screen.getByText("form de administrador")).toBeInTheDocument();
    expect(screen.queryByText("form de login")).not.toBeInTheDocument();
  });

  it("instância com gente continua no login de sempre", () => {
    primeiroAcesso.valor = false;
    render(<AuthLayout />);

    expect(screen.getByTestId("auth-login")).toBeInTheDocument();
    expect(screen.getByText("Entrar", { selector: "p" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Entre no seu CRM." })).toBeInTheDocument();
    expect(screen.getByText("form de login")).toBeInTheDocument();
    expect(screen.queryByText("form de cadastro")).not.toBeInTheDocument();
  });

  it("sem convite, o login não oferece criar conta (cadastro é por convite)", () => {
    primeiroAcesso.valor = false;
    window.history.replaceState(null, "", "/auth");
    render(<AuthLayout />);
    expect(screen.queryByRole("tab", { name: "Criar conta" })).not.toBeInTheDocument();
    expect(screen.queryByText(/criar conta/i)).not.toBeInTheDocument();
  });

  it("com o link do convite, abre em criar conta", () => {
    primeiroAcesso.valor = false;
    window.history.replaceState(null, "", "/auth?cadastro=1");
    render(<AuthLayout />);
    expect(screen.getByRole("tab", { name: "Criar conta" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("form de cadastro")).toBeInTheDocument();
    window.history.replaceState(null, "", "/auth");
  });

  it("um h1 por tela", () => {
    primeiroAcesso.valor = false;
    render(<AuthLayout />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });
});
