import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { escolherSegredo, NOME_SEGREDO, segredoOuColuna } from "./cofre.ts";

Deno.test("o Vault vence a coluna", () => {
  assertEquals(escolherSegredo("do-cofre", "da-coluna"), "do-cofre");
});

Deno.test("sem Vault, a coluna é a reserva; sem nada, vazio", () => {
  assertEquals(escolherSegredo(null, "da-coluna"), "da-coluna");
  assertEquals(escolherSegredo(null, null), "");
  assertEquals(escolherSegredo(null, undefined), "");
});

Deno.test("nomes dos segredos seguem provedor_campo:id", () => {
  assertEquals(NOME_SEGREDO.evolutionApiKey("abc"), "evolution_api_key:abc");
  assertEquals(NOME_SEGREDO.zernioWebhookSecret("x"), "zernio_webhook_secret:x");
});

Deno.test("segredoOuColuna lê pelo rpc get_secret e cai na coluna quando o Vault falha", async () => {
  const comCofre = { rpc: () => Promise.resolve({ data: "v", error: null }) };
  assertEquals(await segredoOuColuna(comCofre, "n", "c"), "v");
  const semCofre = { rpc: () => Promise.resolve({ data: null, error: null }) };
  assertEquals(await segredoOuColuna(semCofre, "n", "c"), "c");
  const comErro = { rpc: () => Promise.resolve({ data: null, error: { message: "fora" } }) };
  assertEquals(await segredoOuColuna(comErro, "n", "c"), "c");
});
