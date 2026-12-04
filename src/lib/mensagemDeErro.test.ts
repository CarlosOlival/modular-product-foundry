import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { mensagemDeErro, MSG } from "./mensagemDeErro";

/** Formato do `{ error }` que o PostgREST devolve: objeto simples, não Error. */
function erroPostgres(code: string, message: string) {
  return { code, message, details: "Key (email)=(a@b.com) already exists.", hint: null };
}

let consoleError: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => consoleError.mockRestore());

describe("mensagemDeErro: casos conhecidos", () => {
  it("sem rede", () => {
    expect(mensagemDeErro(new TypeError("Failed to fetch"), "salvar")).toBe(MSG.semConexao);
    expect(mensagemDeErro({ message: "TypeError: Failed to fetch", details: "", hint: "", code: "" }, "salvar"))
      .toBe(MSG.semConexao);
  });

  it("sessão expirada por status 401 e por JWT expirado", () => {
    expect(mensagemDeErro({ message: "JWT expired", code: "PGRST303", details: null, hint: null }, "salvar"))
      .toBe(MSG.sessaoExpirada);
    expect(mensagemDeErro({ message: "Unauthorized", status: 401 }, "salvar")).toBe(MSG.sessaoExpirada);
  });

  it("sem permissão: 403, 42501, permission denied e RLS", () => {
    expect(mensagemDeErro(erroPostgres("42501", "permission denied for table deals"), "salvar")).toBe(MSG.semPermissao);
    expect(mensagemDeErro({ message: "Forbidden", status: 403 }, "salvar")).toBe(MSG.semPermissao);
    expect(mensagemDeErro(new Error('new row violates row-level security policy for table "x"'), "salvar"))
      .toBe(MSG.semPermissao);
  });

  it("registro duplicado", () => {
    expect(mensagemDeErro(erroPostgres("23505", 'duplicate key value violates unique constraint "x"'), "salvar"))
      .toBe(MSG.duplicado);
  });

  it("chave estrangeira", () => {
    expect(mensagemDeErro(erroPostgres("23503", "update or delete on table violates foreign key constraint"), "excluir"))
      .toBe(MSG.ligadoAOutros);
  });

  it("formato inválido", () => {
    expect(mensagemDeErro(erroPostgres("22P02", 'invalid input syntax for type uuid: "abc"'), "salvar"))
      .toBe(MSG.formatoInvalido);
  });

  it("tempo esgotado", () => {
    expect(mensagemDeErro(erroPostgres("57014", "canceling statement due to statement timeout"), "salvar"))
      .toBe(MSG.demorou);
    expect(mensagemDeErro(new DOMException("The operation was aborted.", "AbortError"), "salvar")).toBe(MSG.demorou);
  });

  it("limite de tentativas", () => {
    expect(mensagemDeErro({ message: "Too Many Requests", status: 429 }, "salvar")).toBe(MSG.muitasTentativas);
    expect(mensagemDeErro(new Error("rate limit exceeded"), "salvar")).toBe(MSG.muitasTentativas);
  });

  it("status de edge function chamada sem erroDeFunction", () => {
    const erro = new FunctionsHttpError(new Response("{}", { status: 401 }));
    expect(mensagemDeErro(erro, "salvar")).toBe(MSG.sessaoExpirada);
  });
});

describe("mensagemDeErro: mensagem nossa", () => {
  it("mantém o texto de um Error lançado pelo app", () => {
    expect(mensagemDeErro(new Error("Escreva a mensagem."), "agendar")).toBe("Escreva a mensagem.");
  });

  it("mantém a mensagem amigável que veio da edge function via erroDeFunction", () => {
    expect(mensagemDeErro(new Error("Os créditos de IA do projeto acabaram."), "gerar o prompt"))
      .toBe("Os créditos de IA do projeto acabaram.");
  });

  it("mantém classe de erro do app (nome começando com Erro)", () => {
    class ErroVozes extends Error {
      constructor(m: string) { super(m); this.name = "ErroVozes"; }
    }
    expect(mensagemDeErro(new ErroVozes("A chave da ElevenLabs não vale mais."), "listar as vozes"))
      .toBe("A chave da ElevenLabs não vale mais.");
  });
});

describe("mensagemDeErro: fallback e log", () => {
  it("cai no fallback com o contexto quando não reconhece", () => {
    expect(mensagemDeErro({ message: "something odd", code: "XX000", details: null, hint: null }, "salvar o webhook"))
      .toBe("Não foi possível salvar o webhook. Tente de novo; se continuar, avise um administrador.");
    expect(mensagemDeErro(undefined, "salvar")).toBe(
      "Não foi possível salvar. Tente de novo; se continuar, avise um administrador.",
    );
    expect(mensagemDeErro(new Error(""), "salvar")).toMatch(/^Não foi possível salvar\./);
  });

  it("erro de biblioteca com texto desconhecido não aparece cru", () => {
    expect(mensagemDeErro(new SyntaxError("Unexpected token < in JSON"), "importar")).toMatch(/^Não foi possível importar\./);
  });

  it("nunca devolve o texto cru de um erro do Postgres", () => {
    const cru = erroPostgres("23505", 'duplicate key value violates unique constraint "contacts_email_key"');
    const desconhecido = erroPostgres("P0001", "trigger blew up on contacts_email_key");
    for (const erro of [cru, desconhecido]) {
      const msg = mensagemDeErro(erro, "salvar");
      expect(msg).not.toContain(erro.message);
      expect(msg).not.toContain("contacts_email_key");
      expect(msg).not.toContain(erro.details);
    }
  });

  it("registra o detalhe técnico no console com o contexto", () => {
    const erro = erroPostgres("XX000", "boom");
    mensagemDeErro(erro, "salvar o webhook");
    expect(consoleError).toHaveBeenCalledWith("[erro] salvar o webhook", erro);
  });
});
