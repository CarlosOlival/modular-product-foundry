// deno test supabase/functions/_shared/importar_test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { acharNoLote, chaveDeFila, chavesDaLinha, linhaCobertaPeloLote, montarContatosDoLote, registrarNoLote } from "./importar.ts";

const existentes = [
  { id: "por-externo", custom_fields: { external_id: "HS-1" }, email: null, phone: null, whatsapp_phone: null },
  { id: "por-email", custom_fields: {}, email: "Ana@Empresa.com", phone: null, whatsapp_phone: null },
  { id: "por-fone", custom_fields: {}, email: null, phone: "+55 (48) 99123-4567", whatsapp_phone: null },
  { id: "por-whatsapp", custom_fields: {}, email: null, phone: null, whatsapp_phone: "5511987654321" },
];
const lote = montarContatosDoLote(existentes);

Deno.test("chaves da linha: e-mail minúsculo e fone pelos 10 últimos dígitos", () => {
  assertEquals(chavesDaLinha({ email: " Ana@Empresa.COM ", phone: "(48) 99123-4567" }), {
    contatoExterno: null, externo: null, email: "ana@empresa.com", fone: "8991234567",
  });
  assertEquals(chavesDaLinha({ phone: "1234" }).fone, null);
});

Deno.test("acha pelo external_id, pelo e-mail sem diferenciar maiúsculas e pelo fone em qualquer formato", () => {
  assertEquals(acharNoLote(lote, { external_id: "HS-1" })?.id, "por-externo");
  assertEquals(acharNoLote(lote, { contact_external_id: "HS-1" })?.id, "por-externo");
  assertEquals(acharNoLote(lote, { email: "ANA@empresa.com" })?.id, "por-email");
  assertEquals(acharNoLote(lote, { phone: "48 99123 4567" })?.id, "por-fone");
  assertEquals(acharNoLote(lote, { whatsapp_phone: "+55 11 98765-4321" })?.id, "por-whatsapp");
});

Deno.test("a ordem é a de antes: externo, e-mail e só depois fone", () => {
  assertEquals(acharNoLote(lote, { external_id: "HS-1", email: "ana@empresa.com" })?.id, "por-externo");
  assertEquals(acharNoLote(lote, { email: "ana@empresa.com", phone: "48991234567" })?.id, "por-email");
});

Deno.test("linha sem nada conhecido é contato novo", () => {
  assertEquals(acharNoLote(lote, { email: "novo@empresa.com", phone: "(21) 99999-0000" }), null);
  assertEquals(acharNoLote(lote, { name: "Só nome" }), null);
});

Deno.test("linha com vírgula, parêntese ou aspas fica fora do lote e volta para a busca de uma em uma", () => {
  assertEquals(linhaCobertaPeloLote({ email: "ana.souza@empresa.com", phone: "48991234567" }), true);
  assertEquals(linhaCobertaPeloLote({ external_id: "id,com,virgula" }), false);
  assertEquals(linhaCobertaPeloLote({ email: "a(b)@empresa.com" }), false);
  assertEquals(linhaCobertaPeloLote({ name: "Só nome" }), true);
});

Deno.test("external_id gravado como número também é achado", () => {
  const l = montarContatosDoLote([{ id: "num", custom_fields: { external_id: 4321 } }]);
  assertEquals(acharNoLote(l, { external_id: "4321" })?.id, "num");
});

Deno.test("contato criado por uma linha é achado pela linha seguinte do mesmo lote, com os campos novos", () => {
  const l = montarContatosDoLote([]);
  assertEquals(acharNoLote(l, { external_id: "HS-9" }), null);
  registrarNoLote(l, { id: "criado", custom_fields: { external_id: "HS-9", origem: "csv" }, email: "novo@empresa.com", phone: null, whatsapp_phone: "5548999990000" });
  assertEquals(acharNoLote(l, { external_id: "HS-9" })?.id, "criado");
  assertEquals(acharNoLote(l, { email: "NOVO@empresa.com" })?.id, "criado");
  assertEquals(acharNoLote(l, { whatsapp_phone: "48 99999-0000" })?.id, "criado");
  assertEquals(acharNoLote(l, { external_id: "HS-9" })?.custom_fields, { external_id: "HS-9", origem: "csv" });
});

Deno.test("linhas com a mesma chave caem na mesma fila", () => {
  assertEquals(chaveDeFila({ external_id: "HS-1", email: "a@b.com" }), "externo:HS-1");
  assertEquals(chaveDeFila({ email: "A@b.com" }), "email:a@b.com");
  assertEquals(chaveDeFila({ phone: "(48) 99123-4567" }), "fone:8991234567");
  assertEquals(chaveDeFila({ name: "Só nome" }), null);
});
