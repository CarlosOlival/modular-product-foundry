// deno test supabase/functions/_shared/primeiroAcesso_test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { quemConfirmarNoPrimeiroAcesso } from "./primeiroAcesso.ts";

const AGORA = new Date("2026-10-26T18:00:00Z");
const recem = (min: number) => new Date(AGORA.getTime() - min * 60_000).toISOString();
const dono = { id: "u1", email: "Dona@Empresa.com", email_confirmed_at: null, created_at: recem(1) };

Deno.test("única conta, recém-criada e sem confirmação: confirma", () => {
  assertEquals(quemConfirmarNoPrimeiroAcesso([dono], "dona@empresa.com", AGORA), "u1");
});

Deno.test("já existe outra conta: não confirma ninguém", () => {
  const outra = { ...dono, id: "u2", email: "outra@empresa.com" };
  assertEquals(quemConfirmarNoPrimeiroAcesso([dono, outra], "dona@empresa.com", AGORA), null);
});

Deno.test("e-mail diferente do da conta: não confirma", () => {
  assertEquals(quemConfirmarNoPrimeiroAcesso([dono], "intruso@empresa.com", AGORA), null);
});

Deno.test("conta já confirmada: nada a fazer", () => {
  const confirmada = { ...dono, email_confirmed_at: recem(1) };
  assertEquals(quemConfirmarNoPrimeiroAcesso([confirmada], "dona@empresa.com", AGORA), null);
});

Deno.test("conta antiga (fora da janela do cadastro): não confirma", () => {
  assertEquals(quemConfirmarNoPrimeiroAcesso([{ ...dono, created_at: recem(60) }], "dona@empresa.com", AGORA), null);
});

Deno.test("instalação vazia: não confirma", () => {
  assertEquals(quemConfirmarNoPrimeiroAcesso([], "dona@empresa.com", AGORA), null);
});
