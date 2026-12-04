// deno test supabase/functions/_shared/entradaPessoa_test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { lerPessoa, normalizarInstagram, normalizarTelefone, rotuloDaPessoa } from "./entradaPessoa.ts";

Deno.test("linha plana do TypeFlow: nome_empresa vira a empresa", () => {
  const p = lerPessoa({ nome: "Ana Souza", email: "ANA@x.com", telefone: "11999990000", nome_empresa: "Loja da Ana", origem: "typeflow" });
  assertEquals(p.primeiroNome, "Ana");
  assertEquals(p.sobrenome, "Souza");
  assertEquals(p.email, "ana@x.com");
  assertEquals(p.telefone, "5511999990000");
  assertEquals(p.empresa, "Loja da Ana");
  assertEquals(p.origem, "typeflow");
  assertEquals(p.instagram, null);
  assertEquals(p.camposExtras, null);
});

Deno.test("empresa continua aceita pelos nomes antigos e como objeto", () => {
  assertEquals(lerPessoa({ email: "a@b.com", company: "Acme" }).empresa, "Acme");
  assertEquals(lerPessoa({ email: "a@b.com", empresa_nome: "Acme" }).empresa, "Acme");
  assertEquals(lerPessoa({ email: "a@b.com", company: { name: "Acme" } }).empresa, "Acme");
  assertEquals(lerPessoa({ contact: { email: "a@b.com" }, nome_empresa: "Fora do bloco" }).empresa, "Fora do bloco");
});

Deno.test("dm.sent do InstaReply: instagram_user identifica a pessoa e vai para custom_fields.instagram", () => {
  const p = lerPessoa({ instagram_user: "@Maria.Silva", message: "oi" });
  assertEquals(p.email, null);
  assertEquals(p.telefone, null);
  assertEquals(p.instagram, "maria.silva");
  assertEquals(p.camposExtras, { instagram: "maria.silva" });
  assertEquals(rotuloDaPessoa(p), "@maria.silva");
});

Deno.test("instagram_username dentro de data.lead soma aos custom_fields enviados", () => {
  const p = lerPessoa({ lead: { instagram_username: "joao_1", custom_fields: { utm_source: "ig" } } });
  assertEquals(p.instagram, "joao_1");
  assertEquals(p.camposExtras, { utm_source: "ig", instagram: "joao_1" });
});

Deno.test("custom_fields que não é objeto é descartado", () => {
  assertEquals(lerPessoa({ email: "a@b.com", custom_fields: "texto" }).camposExtras, null);
  assertEquals(lerPessoa({ email: "a@b.com", custom_fields: ["a", "b"] }).camposExtras, null);
  assertEquals(lerPessoa({ instagram_user: "ana", custom_fields: ["a"] }).camposExtras, { instagram: "ana" });
});

Deno.test("normalizarInstagram aceita @, endereço do perfil e recusa o que não é usuário", () => {
  assertEquals(normalizarInstagram("@Sabrina"), "sabrina");
  assertEquals(normalizarInstagram("https://www.instagram.com/viverdeia/?hl=pt"), "viverdeia");
  assertEquals(normalizarInstagram("instagram.com/x"), "x");
  assertEquals(normalizarInstagram("perfil.inválido!"), null);
  assertEquals(normalizarInstagram("tem espaço"), null);
  assertEquals(normalizarInstagram(""), null);
  assertEquals(normalizarInstagram("a".repeat(31)), null);
});

Deno.test("telefone brasileiro sem DDI ganha 55; curto demais é descartado", () => {
  assertEquals(normalizarTelefone("(11) 98888-7777"), "5511988887777");
  assertEquals(normalizarTelefone("+55 11 98888-7777"), "5511988887777");
  assertEquals(normalizarTelefone("1234"), null);
});

Deno.test("rótulo cai para e-mail e telefone quando não há nome", () => {
  assertEquals(rotuloDaPessoa(lerPessoa({ email: "a@b.com" })), "a@b.com");
  assertEquals(rotuloDaPessoa(lerPessoa({ telefone: "11999990000" })), "5511999990000");
  assertEquals(rotuloDaPessoa(lerPessoa({ observacao: "nada" })), null);
});
