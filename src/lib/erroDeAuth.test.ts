import { describe, expect, it } from "vitest";
import { ERRO_GENERICO_DE_AUTH, emailNaoConfirmado, erroDeAuthEmPortugues, erroDoLinkDeEmail } from "./erroDeAuth";

describe("erroDeAuthEmPortugues", () => {
  it("usa o código do erro quando existe", () => {
    expect(erroDeAuthEmPortugues({ code: "invalid_credentials", message: "Invalid login credentials" }))
      .toBe("E-mail ou senha incorretos.");
  });

  it("traduz o e-mail recusado que aparecia em inglês no cadastro", () => {
    expect(erroDeAuthEmPortugues({ message: "This email address is not allowed. Please use a different email address." }))
      .toMatch(/^Este endereço de e-mail não é aceito/);
  });

  it("traduz conta já existente, senha fraca e limite de tentativas pela mensagem", () => {
    expect(erroDeAuthEmPortugues({ message: "User already registered" })).toMatch(/^Já existe uma conta/);
    expect(erroDeAuthEmPortugues({ message: "Password should be at least 6 characters." })).toMatch(/^Senha fraca/);
    expect(erroDeAuthEmPortugues({ message: "email rate limit exceeded" })).toMatch(/^Muitas tentativas/);
    expect(erroDeAuthEmPortugues({ message: "x", status: 429 })).toMatch(/^Muitas tentativas/);
  });

  it("link vencido e senha repetida não viram e-mail recusado nem senha fraca", () => {
    expect(erroDeAuthEmPortugues({ message: "Email link is invalid or has expired" })).toMatch(/^Este link expirou/);
    expect(erroDeAuthEmPortugues({ code: "otp_expired", message: "x" })).toMatch(/^Este link expirou/);
    expect(erroDeAuthEmPortugues({ message: "New password should be different from the old password." }))
      .toMatch(/^A nova senha precisa ser diferente/);
  });

  it("nunca devolve o texto cru do servidor", () => {
    expect(erroDeAuthEmPortugues({ message: "Something unexpected happened" })).toBe(ERRO_GENERICO_DE_AUTH);
    expect(erroDeAuthEmPortugues(null)).toBe(ERRO_GENERICO_DE_AUTH);
  });
});

describe("emailNaoConfirmado", () => {
  it("reconhece pelo código e pela mensagem", () => {
    expect(emailNaoConfirmado({ code: "email_not_confirmed" })).toBe(true);
    expect(emailNaoConfirmado({ message: "Email not confirmed" })).toBe(true);
    expect(emailNaoConfirmado({ code: "invalid_credentials", message: "Invalid login credentials" })).toBe(false);
    expect(emailNaoConfirmado(null)).toBe(false);
  });
});

describe("erroDoLinkDeEmail", () => {
  it("lê o link vencido que o Supabase devolve no hash", () => {
    expect(erroDoLinkDeEmail("#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired", ""))
      .toMatch(/^Este link expirou/);
  });

  it("também lê da query string", () => {
    expect(erroDoLinkDeEmail("", "?error=access_denied&error_code=otp_expired")).toMatch(/^Este link expirou/);
  });

  it("sem erro na URL, nada", () => {
    expect(erroDoLinkDeEmail("", "?cadastro=1")).toBeNull();
    expect(erroDoLinkDeEmail("#access_token=abc&type=signup", "")).toBeNull();
  });
});
