import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Marca } from "./Marca";
import { StatusPill } from "./StatusPill";
import { DealStatusBadge } from "./deals/DealStatusBadge";
import { MARCA } from "@/config/marca";

describe("Marca", () => {
  it("mostra o nome que vem da configuração, sem 'Viver de IA' fixo", () => {
    render(<Marca fundo="escuro" />);
    expect(screen.getByText(MARCA.nome)).toBeInTheDocument();
    expect(screen.queryByText(/viver de ia/i)).toBeNull();
  });

  it("compacta guarda o nome só para leitor de tela", () => {
    render(<Marca fundo="escuro" compacta />);
    expect(screen.getByText(MARCA.nome)).toHaveClass("sr-only");
  });
});

describe("StatusPill", () => {
  it("usa a pill canônica e o tom pedido, sem cor fixa no style", () => {
    render(<StatusPill tom="forte">Ativo</StatusPill>);
    const pill = screen.getByText("Ativo");
    expect(pill).toHaveClass("via-pill", "via-status--forte");
    expect(pill.getAttribute("style")).toBeNull();
  });

  it("negócio ganho, perdido e aberto saem em tons de navy, não em semáforo", () => {
    const { rerender } = render(<DealStatusBadge status="won" />);
    expect(screen.getByText("Ganho")).toHaveAttribute("data-tom", "forte");
    rerender(<DealStatusBadge status="lost" />);
    expect(screen.getByText("Perdido")).toHaveAttribute("data-tom", "neutro");
    rerender(<DealStatusBadge status="open" />);
    expect(screen.getByText("Em aberto")).toHaveAttribute("data-tom", "suave");
  });
});
