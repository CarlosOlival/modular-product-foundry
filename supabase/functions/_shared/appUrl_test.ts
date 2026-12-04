// deno test supabase/functions/_shared/appUrl_test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { decidirAppUrl, origemPublica } from "./appUrl.ts";

Deno.test("visitante sem login nunca grava, mesmo com Origin válido", () => {
  assertEquals(decidirAppUrl({ origem: "https://site-falso.com", ehAdmin: false, atual: null }), null);
});

Deno.test("admin no primeiro acesso grava a origem publicada", () => {
  assertEquals(
    decidirAppUrl({ origem: "https://crm.cliente.com.br/", ehAdmin: true, atual: null }),
    "https://crm.cliente.com.br",
  );
});

Deno.test("admin não sobrescreve endereço já registrado", () => {
  assertEquals(
    decidirAppUrl({ origem: "https://outro.com", ehAdmin: true, atual: "https://crm.cliente.com.br" }),
    null,
  );
});

Deno.test("variável de ambiente vence e troca o endereço gravado", () => {
  assertEquals(
    decidirAppUrl({
      doAmbiente: "https://crm.novo.com.br",
      origem: "https://site-falso.com",
      ehAdmin: false,
      atual: "https://crm.cliente.com.br",
    }),
    "https://crm.novo.com.br",
  );
});

Deno.test("variável de ambiente igual ao gravado não regrava", () => {
  assertEquals(
    decidirAppUrl({ doAmbiente: "https://crm.cliente.com.br/", ehAdmin: false, atual: "https://crm.cliente.com.br" }),
    null,
  );
});

Deno.test("prévia da Lovable, localhost e http não servem como endereço público", () => {
  assertEquals(origemPublica("https://id-preview--abc123.lovable.app"), null);
  assertEquals(origemPublica("https://id-preview-0edd7155--86df5d75-50df-4efc-bd6d-7b98bc45e5ff.lovable.app"), null);
  assertEquals(origemPublica("https://preview--meu-crm.lovable.app"), null);
  assertEquals(origemPublica("https://abc.lovableproject.com"), null);
  assertEquals(origemPublica("https://localhost:5173"), null);
  assertEquals(origemPublica("http://crm.cliente.com.br"), null);
  assertEquals(origemPublica("javascript:alert(1)"), null);
  assertEquals(origemPublica("não é url"), null);
  assertEquals(origemPublica("https://meu-crm.lovable.app/qualquer/caminho"), "https://meu-crm.lovable.app");
});

Deno.test("admin vindo da prévia não grava nada", () => {
  assertEquals(decidirAppUrl({ origem: "https://id-preview--x.lovable.app", ehAdmin: true, atual: null }), null);
});
