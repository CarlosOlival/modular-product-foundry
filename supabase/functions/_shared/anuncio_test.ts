// deno test supabase/functions/_shared/anuncio_test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { anuncioDaEvolution, anuncioDaMeta, anuncioDoZernio, camposDeOrigem, curto, novoContatoComAnuncio, urlSegura } from "./anuncio.ts";

const referralMeta = {
  source_url: "https://fb.me/abc", source_type: "ad", source_id: "120210000", headline: "Consulta grátis", body: "Agende agora",
  media_type: "image", ctwa_clid: "ARAb123",
};

Deno.test("Meta: referral do clique em anúncio vira origem", () => {
  const a = anuncioDaMeta({ from: "5511999990000", type: "text", text: { body: "oi" }, referral: referralMeta });
  assertEquals(a, { tipo: "ad", idDoAnuncio: "120210000", titulo: "Consulta grátis", url: "https://fb.me/abc", ctwaClid: "ARAb123" });
});

Deno.test("Meta: só o título basta (o referral só vem em clique de anúncio); mensagem comum não tem anúncio", () => {
  assertEquals(anuncioDaMeta({ referral: { headline: "Promo" } })?.titulo, "Promo");
  assertEquals(anuncioDaMeta({ from: "5511999990000", text: { body: "oi" } }), null);
  assertEquals(anuncioDaMeta({ referral: {} }), null);
});

Deno.test("Evolution: externalAdReply dentro do tipo da mensagem, com id do anúncio", () => {
  const a = anuncioDaEvolution({
    extendedTextMessage: {
      text: "Quero saber mais",
      contextInfo: { externalAdReply: { title: "Black Friday", body: "50% off", sourceType: "ad", sourceId: "987", sourceUrl: "https://fb.me/x", ctwaClid: "CLID" } },
    },
  });
  assertEquals(a?.titulo, "Black Friday");
  assertEquals(a?.idDoAnuncio, "987");
  assertEquals(a?.ctwaClid, "CLID");
  assertEquals(anuncioDaEvolution({ conversation: "oi" }), null);
});

Deno.test("Evolution: prévia de link (externalAdReply sem id) não é anúncio; mensagem citada não conta", () => {
  assertEquals(anuncioDaEvolution({
    extendedTextMessage: { text: "olha isso", contextInfo: { externalAdReply: { title: "Site legal", sourceType: "url", sourceUrl: "https://x.com" } } },
  }), null);
  assertEquals(anuncioDaEvolution({
    extendedTextMessage: {
      text: "sobre a sua mensagem",
      contextInfo: { quotedMessage: { extendedTextMessage: { contextInfo: { externalAdReply: { sourceId: "999", title: "Do outro" } } } } },
    },
  }), null);
});

Deno.test("Zernio: referral com identificador forte, em camelCase ou snake_case; só título não basta", () => {
  assertEquals(anuncioDoZernio({ text: "oi", referral: { sourceType: "ad", sourceId: "1", headline: "Promo" } })?.titulo, "Promo");
  assertEquals(anuncioDoZernio({ text: "oi", raw: { referral: { source_id: "2", source_type: "post" } } })?.tipo, "post");
  assertEquals(anuncioDoZernio({ text: "oi", referral: { headline: "Só título" } }), null);
  assertEquals(anuncioDoZernio({ text: "oi", ad: { title: "qualquer coisa", ad_id: "5" } }), null);
  assertEquals(anuncioDoZernio({ text: "oi" }), null);
});

Deno.test("entrada externa é dado: corta no limite, recusa objeto e URL que não é http(s)", () => {
  assertEquals(curto("x".repeat(600), 500)?.length, 500);
  assertEquals(curto({ a: 1 }, 100), null);
  assertEquals(curto(["a"], 100), null);
  assertEquals(curto(42, 100), "42");
  assertEquals(urlSegura("javascript:alert(1)"), null);
  assertEquals(urlSegura("data:text/html,oi"), null);
  assertEquals(urlSegura("https://fb.me/abc"), "https://fb.me/abc");
  assertEquals(urlSegura("não é url"), null);
  const a = anuncioDaMeta({ referral: { source_id: "1", headline: { objeto: true }, source_url: "javascript:x" } });
  assertEquals(a, { tipo: null, idDoAnuncio: "1", titulo: null, url: null, ctwaClid: null });
});

Deno.test("campos de origem seguem as chaves de UTM dos formulários; só ctwaClid vira 'anúncio'", () => {
  const campos = camposDeOrigem(anuncioDaMeta({ referral: referralMeta })!);
  assertEquals(campos, {
    utm_source: "meta", utm_medium: "ctwa", utm_campaign: "Consulta grátis", utm_content: "120210000", anuncio_id: "120210000", ctwa_clid: "ARAb123", anuncio_url: "https://fb.me/abc",
  });
  assertEquals(camposDeOrigem({ tipo: "post", idDoAnuncio: "55", titulo: null, url: null, ctwaClid: null }), { utm_source: "meta", utm_medium: "post", utm_campaign: "55", utm_content: "55", anuncio_id: "55" });
  assertEquals(camposDeOrigem({ tipo: null, idDoAnuncio: null, titulo: null, url: null, ctwaClid: "C1" }), { utm_source: "meta", utm_medium: "ctwa", utm_campaign: "anúncio", ctwa_clid: "C1" });
});

Deno.test("contato novo ganha source meta_ads e os UTMs sem perder o que já vinha; sem anúncio fica como veio", () => {
  const base = { first_name: "Ana", status: "lead", source: "whatsapp", custom_fields: { channel: "whatsapp" } };
  const com = novoContatoComAnuncio(base, anuncioDaMeta({ referral: referralMeta }));
  assertEquals(com.source, "meta_ads");
  assertEquals((com.custom_fields as Record<string, unknown>).utm_campaign, "Consulta grátis");
  assertEquals((com.custom_fields as Record<string, unknown>).channel, "whatsapp");
  assertEquals(novoContatoComAnuncio(base, null), base);
});
