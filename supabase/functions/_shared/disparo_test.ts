// deno test supabase/functions/_shared/disparo_test.ts
import { assertEquals, assertMatch } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { chaveDaLista, contatoAtendeCriterios, montarListaParaDisparo, telefoneParaDisparo } from "./disparo.ts";
import { urlPublicaHttps } from "./urlPublica.ts";

Deno.test("telefone: WhatsApp primeiro, fixo como reserva, 55 para número brasileiro, DDI de fora fica", () => {
  assertEquals(telefoneParaDisparo("(11) 98888-7777", null), "5511988887777");
  assertEquals(telefoneParaDisparo(null, "11 3333-4444"), "551133334444");
  assertEquals(telefoneParaDisparo("5511988887777", null), "5511988887777");
  assertEquals(telefoneParaDisparo("+44 20 7946 0958", null), "442079460958");
  assertEquals(telefoneParaDisparo("98888-7777", "123"), null);
});

Deno.test("lista do Disparo: sem telefone fica de fora, repetido entra uma vez, nome cai para o número", () => {
  const r = montarListaParaDisparo("  Leads de outubro  ", [
    { first_name: "Ana", last_name: "Souza", whatsapp_phone: "11999990000", phone: null, tags: ["VIP"] },
    { first_name: "Ana", last_name: "Souza", whatsapp_phone: null, phone: "(11) 99999-0000", tags: [] },
    { first_name: "Sem", last_name: "Fone", whatsapp_phone: null, phone: null, tags: [] },
    { first_name: "", last_name: null, whatsapp_phone: "5521988887777", phone: null, tags: ["Novo", "Site"] },
  ]);
  assertEquals(r.lista.list_name, "Leads de outubro");
  assertEquals(r.lista.contacts, [
    { name: "Ana Souza", phone: "5511999990000", tags: ["VIP"] },
    { name: "5521988887777", phone: "5521988887777", tags: ["Novo", "Site"] },
  ]);
  assertEquals(r.semTelefone, 1);
  assertEquals(r.repetidos, 1);
  assertEquals(montarListaParaDisparo("", []).lista.list_name, "Grupo do Flow CRM");
});

Deno.test("critérios do grupo dinâmico: os mesmos da tela", () => {
  const agora = Date.parse("2026-10-28T12:00:00Z");
  const c = { first_name: "Ana", last_name: null, whatsapp_phone: null, phone: null, tags: [], status: "lead", lead_score: 40, updated_at: "2026-10-01T00:00:00Z", tagIds: ["t1", "t2"] };
  assertEquals(contatoAtendeCriterios(c, null, agora), true);
  assertEquals(contatoAtendeCriterios(c, {}, agora), true);
  assertEquals(contatoAtendeCriterios(c, { status: ["lead", "customer"] }, agora), true);
  assertEquals(contatoAtendeCriterios(c, { status: ["customer"] }, agora), false);
  assertEquals(contatoAtendeCriterios(c, { tagIds: ["t1"] }, agora), true);
  assertEquals(contatoAtendeCriterios(c, { tagIds: ["t1", "t9"] }, agora), false);
  assertEquals(contatoAtendeCriterios(c, { minScore: 40 }, agora), true);
  assertEquals(contatoAtendeCriterios(c, { minScore: 41 }, agora), false);
  assertEquals(contatoAtendeCriterios(c, { inactiveDays: 20 }, agora), true);
  assertEquals(contatoAtendeCriterios(c, { inactiveDays: 60 }, agora), false);
  assertEquals(contatoAtendeCriterios({ ...c, updated_at: null }, { inactiveDays: 1 }, agora), false);
});

Deno.test("chave de idempotência muda com o conteúdo, não com a ordem", async () => {
  const a = await chaveDaLista("g1", { list_name: "L", contacts: [{ name: "a", phone: "1", tags: [] }, { name: "b", phone: "2", tags: [] }] });
  const b = await chaveDaLista("g1", { list_name: "L", contacts: [{ name: "b", phone: "2", tags: [] }, { name: "a", phone: "1", tags: [] }] });
  const c = await chaveDaLista("g1", { list_name: "L", contacts: [{ name: "a", phone: "1", tags: [] }, { name: "c", phone: "3", tags: [] }] });
  assertEquals(a, b);
  assertEquals(a === c, false);
  assertMatch(a, /^g1:[0-9a-f]{32}$/);
});

Deno.test("URL pública só https em host público", () => {
  assertEquals(urlPublicaHttps("https://disparo.exemplo.com/functions/v1/lists-inbound"), "https://disparo.exemplo.com/functions/v1/lists-inbound");
  assertEquals(urlPublicaHttps("http://disparo.exemplo.com/x"), null);
  for (const host of ["10.0.0.1", "localhost", "[::1]", "169.254.169.254", "100.64.0.1", "app.internal", "u:p@x.com"]) {
    assertEquals(urlPublicaHttps(`https://${host}/x`), null, host);
  }
});

Deno.test("destino por serviço: wss só para o LiveKit; https para o resto", async () => {
  const { destinoValido, urlPublicaWss } = await import("./urlPublica.ts");
  assertEquals(urlPublicaWss("wss://projeto.livekit.cloud"), "wss://projeto.livekit.cloud");
  assertEquals(urlPublicaWss("ws://projeto.livekit.cloud"), null);
  assertEquals(urlPublicaWss("wss://10.0.0.5"), null);
  assertEquals(destinoValido("livekit_url", "wss://projeto.livekit.cloud"), "wss://projeto.livekit.cloud");
  assertEquals(destinoValido("livekit_url", "https://projeto.livekit.cloud"), null);
  assertEquals(destinoValido("disparo_url", "wss://x.exemplo.com"), null);
  assertEquals(destinoValido("disparo_url", "https://x.exemplo.com/y"), "https://x.exemplo.com/y");
});
