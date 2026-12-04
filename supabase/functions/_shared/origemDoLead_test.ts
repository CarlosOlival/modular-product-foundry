// deno test supabase/functions/_shared/origemDoLead_test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { camposDeOrigemDe, normalizarPlataforma, origemDoAnuncio, origemDoLead, semCamposDeOrigem } from "./origemDoLead.ts";

// Corpo do contrato (docs/INTEGRACAO-GESTOR-DE-TRAFEGO.md), como o Subido manda.
const doSubido = {
  name: "Ana Souza",
  email: "ana@ex.com",
  phone: "5511999998888",
  source: "meta_ads",
  utm: { source: "facebook", medium: "paid", campaign: "[CONV] Implantes", content: "Vídeo depoimento 2", term: null },
  ad: { platform: "meta", campaign_id: "1202001", adset_id: "1202002", ad_id: "1202003", form_id: "77" },
  custom_fields: { subido_lead_id: "L1" },
};

Deno.test("Subido: utm e ad viram as chaves dos formulários e de anuncio.ts", () => {
  assertEquals(origemDoLead(doSubido), {
    campos: {
      utm_source: "facebook", utm_medium: "paid", utm_campaign: "[CONV] Implantes", utm_content: "Vídeo depoimento 2",
      anuncio_id: "1202003", anuncio_campanha_id: "1202001", anuncio_conjunto_id: "1202002", anuncio_formulario_id: "77",
      anuncio_plataforma: "meta",
    },
    deAnuncio: true,
    origem: "meta_ads",
  });
});

Deno.test("utm_* soltos: topo de data vence data.lead, que vence custom_fields; data.utm vence todos", () => {
  assertEquals(origemDoLead({ email: "a@b.c", utm_campaign: "Topo", lead: { utm_campaign: "Lead" } })?.campos, { utm_campaign: "Topo" });
  assertEquals(origemDoLead({ lead: { email: "a@b.c", utm_source: "google", utm_campaign: "Lead" } })?.campos, { utm_source: "google", utm_campaign: "Lead" });
  assertEquals(origemDoLead({ contact: { email: "a@b.c", custom_fields: { utm_medium: "cpc" } } })?.campos, { utm_medium: "cpc" });
  assertEquals(origemDoLead({ utm: { campaign: "Objeto" }, utm_campaign: "Solto" })?.campos, { utm_campaign: "Objeto" });
  assertEquals(origemDoLead({ utm: { utm_term: "implante" } })?.campos, { utm_term: "implante" });
});

Deno.test("rastreio do clique: gclid, fbclid, referrer e página de entrada entram com as UTMs", () => {
  assertEquals(
    origemDoLead({ email: "a@b.c", utm_campaign: "Out", gclid: "G1", fbclid: "F1", referrer: "https://google.com/", page_url: "https://site.com/lp" })?.campos,
    { utm_campaign: "Out", gclid: "G1", fbclid: "F1", referrer: "https://google.com/", landing_page: "https://site.com/lp" },
  );
  assertEquals(origemDoLead({ lead: { email: "a@b.c", gclid: "G2" } })?.campos, { gclid: "G2" });
  assertEquals(origemDoLead({ utm: { gclid: "G3", referer: "https://bing.com/" } })?.campos, { gclid: "G3", referrer: "https://bing.com/" });
  assertEquals(origemDoLead({ custom_fields: { fbclid: "F2", landing_page: "https://site.com/b" } })?.campos, { fbclid: "F2", landing_page: "https://site.com/b" });
});

Deno.test("rastreio do clique passa só pela função do banco e o negócio herda", () => {
  assertEquals(
    semCamposDeOrigem({ email: "a@b.c", custom_fields: { gclid: "G1", landing_page: "https://site.com/lp", cpf: "123" } }),
    { email: "a@b.c", custom_fields: { cpf: "123" } },
  );
  assertEquals(
    camposDeOrigemDe({ gclid: "G1", fbclid: "", referrer: "https://google.com/", instagram: "ana" }),
    { gclid: "G1", referrer: "https://google.com/" },
  );
});

Deno.test("rastreio do clique: página com mais de 500 caracteres é cortada, não descartada", () => {
  const longa = `https://site.com/${"a".repeat(600)}`;
  assertEquals((origemDoLead({ page_url: longa })?.campos.landing_page as string).length, 500);
});

Deno.test("rastreio do clique sozinho não faz do lead um lead de anúncio", () => {
  const r = origemDoLead({ gclid: "G1" });
  assertEquals(r?.deAnuncio, false);
  assertEquals(r?.origem, null);
});

Deno.test("sem UTM nem anúncio não há origem; UTM sem anúncio não troca a origem do contato", () => {
  assertEquals(origemDoLead({ email: "a@b.c", source: "site" }), null);
  assertEquals(origemDoLead({ utm: {}, ad: {} }), null);
  const soUtm = origemDoLead({ utm_source: "newsletter", utm_campaign: "Out" });
  assertEquals(soUtm?.deAnuncio, false);
  assertEquals(soUtm?.origem, null);
});

Deno.test("anúncio sem utm_campaign: a campanha recebe o id da campanha, senão o do anúncio", () => {
  assertEquals(origemDoLead({ ad: { campaign_id: "C1", ad_id: "A1" } })?.campos.utm_campaign, "C1");
  assertEquals(origemDoLead({ ad: { ad_id: "A1" } })?.campos, {
    anuncio_id: "A1", utm_source: "meta", utm_campaign: "A1",
  });
  assertEquals(origemDoLead({ ad: { platform: "Google Ads", adId: "G9" } })?.campos.utm_source, "google");
  // Só a plataforma, sem id nenhum, não é anúncio identificado.
  assertEquals(origemDoLead({ ad: { platform: "meta" } }), null);
});

Deno.test("plataforma: Meta e as redes dela viram meta_ads; o resto vira <plataforma>_ads", () => {
  assertEquals(normalizarPlataforma("Instagram"), "meta");
  assertEquals(normalizarPlataforma("Facebook Ads"), "meta");
  assertEquals(normalizarPlataforma("TikTok"), "tiktok");
  assertEquals(normalizarPlataforma("  "), null);
  assertEquals(normalizarPlataforma({ x: 1 }), null);
  assertEquals(origemDoAnuncio(null), "meta_ads");
  assertEquals(origemDoAnuncio("meta"), "meta_ads");
  assertEquals(origemDoAnuncio("google"), "google_ads");
  assertEquals(origemDoLead({ ad: { platform: "tiktok", ad_id: "T1" } })?.origem, "tiktok_ads");
});

Deno.test("entrada externa é dado: objeto vira nada, texto longo é cortado", () => {
  const r = origemDoLead({ utm: { campaign: { nested: true }, source: "x".repeat(900) }, ad: { ad_id: "9".repeat(300) } });
  assertEquals(r?.campos.utm_source && (r.campos.utm_source as string).length, 500);
  assertEquals((r?.campos.anuncio_id as string).length, 100);
  assertEquals(r?.campos.utm_campaign, "9".repeat(100));
});

Deno.test("o negócio herda só as chaves de origem do contato", () => {
  assertEquals(
    camposDeOrigemDe({ utm_campaign: "X", anuncio_id: "1", instagram: "ana", subido_lead_id: "L1", utm_term: "" }),
    { utm_campaign: "X", anuncio_id: "1" },
  );
  assertEquals(camposDeOrigemDe(null), {});
});

Deno.test("as chaves de origem saem de custom_fields antes do upsert genérico, o resto fica", () => {
  assertEquals(
    semCamposDeOrigem({ email: "a@b.c", custom_fields: { utm_campaign: "X", subido_lead_id: "L1" } }),
    { email: "a@b.c", custom_fields: { subido_lead_id: "L1" } },
  );
  assertEquals(
    semCamposDeOrigem({ lead: { email: "a@b.c", custom_fields: { anuncio_id: "1", cor: "azul" } } }),
    { lead: { email: "a@b.c", custom_fields: { cor: "azul" } } },
  );
  const semCampos = { email: "a@b.c" };
  assertEquals(semCamposDeOrigem(semCampos), semCampos);
});
