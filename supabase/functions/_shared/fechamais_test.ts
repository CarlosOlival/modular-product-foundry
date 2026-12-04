// deno test supabase/functions/_shared/fechamais_test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { chaveDePedido, etapaSeguinte, lerRespostaDoFechaMais, montarPedidoDeProposta, propostaRecente, urlDoFechaMaisValida } from "./fechamais.ts";

Deno.test("pedido de proposta segue o contrato do Fecha+", () => {
  const p = montarPedidoDeProposta({
    id: "evt-1",
    deal: { id: "d1", title: "Plano Anual", value: 1500, currency: "BRL" },
    itens: [
      { quantity: 2, unit_price: 250, billing: "monthly", product: { name: "Plano", billing: "monthly" } },
      { quantity: 1, unit_price: 1000, billing: null, product: null },
    ],
    contato: { first_name: "Ana", last_name: "Souza", email: "ana@x.com", whatsapp_phone: "5511999990000", phone: null },
    empresa: { name: "Acme" },
    dono: { full_name: "Sabrina", email: "sabrina@viverdeia.ai" },
  });
  assertEquals(p.event, "deal.proposal_requested");
  assertEquals(p.data.deal.products, [
    { name: "Plano", quantity: 2, unit_price: 250, recurrence: "monthly" },
    { name: "Item", quantity: 1, unit_price: 1000, recurrence: "one_time" },
  ]);
  assertEquals(p.data.contact, { name: "Ana Souza", email: "ana@x.com", phone: "5511999990000" });
  assertEquals(p.data.company, { name: "Acme" });
  assertEquals(p.data.owner, { name: "Sabrina", email: "sabrina@viverdeia.ai" });
});

Deno.test("sem contato, empresa ou dono, os blocos vão nulos", () => {
  const p = montarPedidoDeProposta({ id: "e", deal: { id: "d", title: "t", value: 0, currency: "BRL" }, itens: [], contato: null, empresa: null, dono: null });
  assertEquals(p.data.contact, null);
  assertEquals(p.data.company, null);
  assertEquals(p.data.owner, null);
  assertEquals(p.data.deal.products, []);
});

Deno.test("URL do Fecha+ só https em host público; resposta precisa de public_url válida", () => {
  assertEquals(urlDoFechaMaisValida("https://x.supabase.co/functions/v1/proposal-inbound"), "https://x.supabase.co/functions/v1/proposal-inbound");
  assertEquals(urlDoFechaMaisValida("javascript:alert(1)"), null);
  assertEquals(urlDoFechaMaisValida("http://x.supabase.co/functions/v1/proposal-inbound"), null);
  for (const host of ["localhost", "127.0.0.1", "10.0.0.5", "192.168.1.9", "172.16.0.1", "169.254.169.254", "100.64.0.1", "[::1]", "8.8.8.8", "app.local", "svc.internal"]) {
    assertEquals(urlDoFechaMaisValida(`https://${host}/proposal-inbound`), null, host);
  }
  assertEquals(urlDoFechaMaisValida("https://user:senha@fecha.mais/x"), null);
  assertEquals(urlDoFechaMaisValida(""), null);
  assertEquals(lerRespostaDoFechaMais({ proposal_id: "p1", public_url: "https://fecha.mais/p/abc" }), { proposalId: "p1", publicUrl: "https://fecha.mais/p/abc" });
  assertEquals(lerRespostaDoFechaMais({ public_url: "ftp://x" }), null);
  assertEquals(lerRespostaDoFechaMais("texto"), null);
});

Deno.test("etapa seguinte do mesmo funil; última fica onde está; etapa final não recebe o aceite", () => {
  const etapas = [{ id: "c", order: 2 }, { id: "a", order: 0 }, { id: "b", order: 1 }];
  assertEquals(etapaSeguinte(etapas, "a")?.id, "b");
  assertEquals(etapaSeguinte(etapas, "c"), null);
  assertEquals(etapaSeguinte(etapas, null)?.id, "a");
  const comFinal = [{ id: "p", name: "Proposta", order: 0, win_probability: 50 }, { id: "g", name: "Ganho", order: 1, win_probability: 100 }];
  assertEquals(etapaSeguinte(comFinal, "p"), null);
  const fechamento = [{ id: "p", name: "Proposta", order: 0, win_probability: 50 }, { id: "f", name: "Fechamento", order: 1, win_probability: 80 }];
  assertEquals(etapaSeguinte(fechamento, "p"), null);
});

Deno.test("idempotência: chave estável por negócio e etapa; proposta recente é reaproveitada", () => {
  assertEquals(chaveDePedido("d1", "s1"), "d1:s1");
  assertEquals(chaveDePedido("d1", null), "d1:sem-etapa");
  const agora = Date.parse("2026-10-28T03:00:00Z");
  const recente = { proposta_fechamais: { public_url: "https://fecha.mais/p/1", proposal_id: "p1", enviada_em: "2026-10-28T02:55:00Z" } };
  assertEquals(propostaRecente(recente, agora), { public_url: "https://fecha.mais/p/1", proposal_id: "p1" });
  const antiga = { proposta_fechamais: { public_url: "https://fecha.mais/p/1", enviada_em: "2026-10-28T01:00:00Z" } };
  assertEquals(propostaRecente(antiga, agora), null);
  assertEquals(propostaRecente({ proposta_fechamais: { public_url: "javascript:x", enviada_em: "2026-10-28T02:59:00Z" } }, agora), null);
  assertEquals(propostaRecente(null, agora), null);
});
