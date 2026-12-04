// deno test supabase/functions/_shared/webhookLote_test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { chaveDoItem, lerCorpo, MAX_ITENS_POR_LOTE, resumoDoLote } from "./webhookLote.ts";

// Linha como o TypeFlow manda (typeflow_leads, select *).
const leadTypeFlow = (id: string) => ({
  id, nome: "Ana", email: "ana@x.com", telefone: "11999990000", nome_empresa: "Loja", criado_em: "2026-10-26T10:00:00Z",
});

Deno.test("objeto único continua aceito como antes", () => {
  const r = lerCorpo({ action: "contact.upsert", data: { email: "a@b.com" } });
  assertEquals(r.ok && r.lista, false);
  assertEquals(r.ok && r.itens.length, 1);
});

Deno.test("lista do TypeFlow é aceita", () => {
  const r = lerCorpo([leadTypeFlow("l1"), leadTypeFlow("l2")]);
  assertEquals(r.ok && r.lista, true);
  assertEquals(r.ok && r.itens.length, 2);
});

Deno.test("lista vazia, grande demais ou com item que não é objeto: erro", () => {
  assertEquals(lerCorpo([]).ok, false);
  assertEquals(lerCorpo(Array.from({ length: MAX_ITENS_POR_LOTE + 1 }, (_, i) => leadTypeFlow(`l${i}`))).ok, false);
  assertEquals(lerCorpo([leadTypeFlow("l1"), "texto"]).ok, false);
  assertEquals(lerCorpo([[1]]).ok, false);
  assertEquals(lerCorpo("texto").ok, false);
  assertEquals(lerCorpo(null).ok, false);
});

Deno.test("chave de idempotência do objeto único não mudou", () => {
  assertEquals(chaveDoItem({ id: "evt1", data: {} }, null, 0, false), "evt1");
  assertEquals(chaveDoItem({ id: "evt1" }, null, 0, false), null);
  assertEquals(chaveDoItem({ id: "evt1", data: {} }, "hdr", 0, false), "hdr");
});

Deno.test("item de lista usa o id do lead, ou o header com a posição", () => {
  assertEquals(chaveDoItem(leadTypeFlow("l7"), null, 3, true), "l7");
  assertEquals(chaveDoItem(leadTypeFlow("l7"), "lote-9", 3, true), "lote-9:3");
  assertEquals(chaveDoItem({ nome: "sem id" }, null, 0, true), null);
  assertEquals(chaveDoItem({ id: 42 }, null, 0, true), "42");
});

Deno.test("resumo conta repetido como inserido e falha à parte", () => {
  const r = resumoDoLote([
    { status: "success", http: 200, resposta: { ok: true, contact_id: "c1" } },
    { status: "duplicate", http: 200, resposta: { ok: true, duplicate: true } },
    { status: "failed", http: 422, resposta: { error: "Informe email ou telefone." } },
  ]);
  assertEquals(r.total, 3);
  assertEquals(r.inserted, 2);
  assertEquals(r.failed, 1);
  assertEquals(r.ok, false);
  assertEquals(r.results[2] as Record<string, unknown>, { index: 2, http_status: 422, error: "Informe email ou telefone." });
});
