import { describe, expect, it } from "vitest";
import {
  FONTES_DA_VARIAVEL, motivoDasVariaveis, previaDaCampanha, variaveisIniciais,
} from "./campanhaVariaveis";

const CORPO = "Olá {{1}}, a {{2}} foi selecionada. Seu horário: {{3}}.";

describe("variaveisIniciais", () => {
  it("cria uma variável por {{n}}: nome depois do cumprimento, o resto para a pessoa escolher", () => {
    expect(variaveisIniciais(CORPO)).toEqual([
      { fonte: "nome", valor: "" },
      { fonte: "fixo", valor: "" },
      { fonte: "fixo", valor: "" },
    ]);
  });

  it("template sem variável não pede nada", () => {
    expect(variaveisIniciais("Sua matrícula foi confirmada.")).toEqual([]);
  });
});

describe("previaDaCampanha", () => {
  it("mostra o dado do contato entre colchetes e o texto fixo como vai sair", () => {
    const variaveis = [
      { fonte: "nome" as const, valor: "" },
      { fonte: "empresa" as const, valor: "sua escola" },
      { fonte: "fixo" as const, valor: "amanhã às 10h" },
    ];
    expect(previaDaCampanha(CORPO, variaveis)).toBe("Olá [Nome], a [Empresa] foi selecionada. Seu horário: amanhã às 10h.");
  });

  it("texto fixo ainda vazio aparece como a variável, para a falta ficar visível", () => {
    expect(previaDaCampanha("Olá {{1}}", [{ fonte: "fixo", valor: " " }])).toBe("Olá {{1}}");
  });
});

describe("motivoDasVariaveis", () => {
  it("texto fixo vazio bloqueia e diz qual variável", () => {
    expect(motivoDasVariaveis([{ fonte: "nome", valor: "" }, { fonte: "fixo", valor: "" }])).toBe("Escreva o texto da variável {{2}}.");
  });

  it("quebra de linha não passa: o WhatsApp recusa", () => {
    expect(motivoDasVariaveis([{ fonte: "fixo", valor: "a\nb" }])).toBe("A variável {{1}} não pode ter quebra de linha.");
  });

  it("dado do contato sem texto reserva pode avançar", () => {
    expect(motivoDasVariaveis([{ fonte: "empresa", valor: "" }])).toBeNull();
    expect(motivoDasVariaveis([])).toBeNull();
  });
});

describe("FONTES_DA_VARIAVEL", () => {
  it("usa as mesmas chaves que o disparador lê (supabase/functions/_shared/campanha.ts)", () => {
    expect(FONTES_DA_VARIAVEL.map((f) => f.valor)).toEqual(["nome", "sobrenome", "nome_completo", "empresa", "email", "telefone", "fixo"]);
  });
});
