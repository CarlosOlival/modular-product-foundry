import type { ReactNode } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { Award, LayoutDashboard, Users } from "lucide-react";
import { AppShell, type NavGroup } from "./AppShell";

const grupos: NavGroup[] = [
  { label: "Analytics", items: [{ to: "/dashboard", label: "Dashboard", icon: LayoutDashboard }, { to: "/lead-scoring", label: "Lead Scoring", icon: Award }] },
  { label: "CRM", items: [{ to: "/contacts", label: "Contatos", icon: Users }] },
  { label: "Conta", items: [{ to: "/settings", label: "Configurações", icon: Users }] },
];

function Link({ to, children, className }: { to: string; className?: string; children: ReactNode }) {
  return <a href={to} className={className}>{children}</a>;
}

function montar(caminho = "/contacts", abertosPorPadrao?: string[]) {
  return render(
    <AppShell produto="Flow CRM" groups={grupos} currentPath={caminho} linkAs={Link} abertosPorPadrao={abertosPorPadrao}>
      <p>conteúdo</p>
    </AppShell>,
  );
}

const sidebar = () => screen.getByRole("navigation");

describe("AppShell: grupos do menu recolhíveis", () => {
  beforeEach(() => localStorage.clear());

  it("começa com todos os grupos abertos", () => {
    montar();
    expect(within(sidebar()).getByText("Dashboard")).toBeInTheDocument();
    expect(within(sidebar()).getByRole("button", { name: "Analytics" })).toHaveAttribute("aria-expanded", "true");
  });

  it("clicar no título recolhe e abre o grupo, e a escolha fica guardada", () => {
    const { unmount } = montar();
    const titulo = within(sidebar()).getByRole("button", { name: "Analytics" });
    fireEvent.click(titulo);
    expect(titulo).toHaveAttribute("aria-expanded", "false");
    expect(within(sidebar()).queryByText("Dashboard")).toBeNull();

    unmount();
    montar();
    expect(within(sidebar()).queryByText("Dashboard")).toBeNull();

    fireEvent.click(within(sidebar()).getByRole("button", { name: "Analytics" }));
    expect(within(sidebar()).getByText("Dashboard")).toBeInTheDocument();
  });

  it("o grupo da tela atual não recolhe: o item ativo nunca some", () => {
    montar("/contacts");
    const titulo = within(sidebar()).getByRole("button", { name: "CRM" });
    fireEvent.click(titulo);
    expect(titulo).toHaveAttribute("aria-expanded", "true");
    expect(within(sidebar()).getByText("Contatos")).toBeInTheDocument();
  });

  it("guardado como recolhido, o grupo abre sozinho quando a tela atual é dele", () => {
    localStorage.setItem("ds-nav-grupos", JSON.stringify({ CRM: false }));
    montar("/contacts");
    expect(within(sidebar()).getByText("Contatos")).toBeInTheDocument();
  });

  it("com abertosPorPadrao, só esses grupos (e o da tela atual) começam abertos", () => {
    montar("/contacts", ["Analytics"]);
    expect(within(sidebar()).getByText("Dashboard")).toBeInTheDocument();
    expect(within(sidebar()).getByText("Contatos")).toBeInTheDocument();
    expect(within(sidebar()).queryByText("Configurações")).toBeNull();
    expect(within(sidebar()).getByRole("button", { name: "Conta" })).toHaveAttribute("aria-expanded", "false");
  });

  it("grupo fechado por padrão abre no clique e continua aberto ao voltar", () => {
    const { unmount } = montar("/contacts", ["Analytics"]);
    fireEvent.click(within(sidebar()).getByRole("button", { name: "Conta" }));
    expect(within(sidebar()).getByText("Configurações")).toBeInTheDocument();
    unmount();
    montar("/contacts", ["Analytics"]);
    expect(within(sidebar()).getByText("Configurações")).toBeInTheDocument();
  });
});
