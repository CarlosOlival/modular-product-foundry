// Origem de mídia de um lead que chega pelo webhook de entrada (lead.created e
// sinônimos). O Gestor de Tráfego Subido manda `data.utm` e `data.ad`; outras
// ferramentas mandam `utm_*` soltos no topo de `data`, em `data.lead`/`data.contact`
// ou dentro de `custom_fields`. Tudo vira as chaves que os formulários de captura
// (utm_*) e o clique-para-conversar (_shared/anuncio.ts) já gravam, para um
// relatório por campanha ou por anúncio não precisar saber por onde o lead entrou.
//
// A gravação é pela função do banco contato_registra_anuncio (primeiro toque:
// contato que já tem utm_campaign não muda) e o negócio herda do contato por
// negocio_registra_anuncio. Testado em origemDoLead_test.ts.
import {
  CAMPO_ANUNCIO_CAMPANHA_ID, CAMPO_ANUNCIO_CONJUNTO_ID, CAMPO_ANUNCIO_FORMULARIO_ID, CAMPO_ANUNCIO_ID, CAMPO_ANUNCIO_PLATAFORMA,
  CHAVES_DE_ANUNCIO, CHAVES_DE_CLIQUE, curto, ORIGEM_ANUNCIO,
} from "./anuncio.ts";
import { blocoPessoa, type Dados } from "./entradaPessoa.ts";

/** Mesmo teto dos formulários (TAMANHO_MAX de formRules.ts) e dos ids de anúncio.ts. */
const MAX_UTM = 500;
const MAX_ID = 100;

const UTMS = ["source", "medium", "campaign", "content", "term"] as const;

/** Chave gravada → nomes aceitos no corpo, para cada item de CHAVES_DE_CLIQUE. */
const NOMES_DO_CLIQUE: Record<(typeof CHAVES_DE_CLIQUE)[number], string[]> = {
  gclid: ["gclid"],
  fbclid: ["fbclid"],
  referrer: ["referrer", "referer"],
  landing_page: ["landing_page", "page_url"],
};

/** Plataformas que a Meta agrupa: todas viram a mesma origem do clique-para-conversar. */
const PLATAFORMAS_META = new Set(["meta", "facebook", "instagram", "fb", "ig", "messenger", "whatsapp"]);

const obj = (v: unknown): Dados | null => (v && typeof v === "object" && !Array.isArray(v) ? v as Dados : null);

function primeiroTexto(fontes: (Dados | null)[], chaves: string[], max: number): string | null {
  for (const f of fontes) {
    if (!f) continue;
    for (const c of chaves) {
      const v = curto(f[c], max);
      if (v) return v;
    }
  }
  return null;
}

/** "Facebook Ads" → "facebook_ads"; o que sobrar sem letra vira null. */
export function normalizarPlataforma(v: unknown): string | null {
  const bruto = curto(v, MAX_ID);
  if (!bruto) return null;
  const limpo = bruto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/_ads$/, "").slice(0, 30);
  if (!limpo) return null;
  return PLATAFORMAS_META.has(limpo) ? "meta" : limpo;
}

/**
 * `contacts.source` de quem veio por anúncio: Meta (ou plataforma não informada)
 * usa ORIGEM_ANUNCIO, a mesma do clique-para-conversar; outra plataforma vira
 * `<plataforma>_ads` (google_ads, tiktok_ads), no mesmo formato.
 */
export function origemDoAnuncio(plataforma: string | null): string {
  return !plataforma || plataforma === "meta" ? ORIGEM_ANUNCIO : `${plataforma}_ads`;
}

export interface OrigemDoLead {
  /** Só chaves de CHAVES_DE_ANUNCIO, com texto curto; vazio quando nada veio. */
  campos: Dados;
  /** Veio `data.ad` com algum id: o lead é de anúncio. */
  deAnuncio: boolean;
  /** Origem a usar no contato quando a dele for genérica (null: não é anúncio). */
  origem: string | null;
}

/**
 * Lê UTM e anúncio do `data` do webhook. Prioridade, do mais explícito ao mais
 * solto: `data.utm` > `utm_*` no topo de `data` > `utm_*` em `data.lead`/`data.contact`
 * > `utm_*` dentro de `custom_fields`. Sem anúncio nem UTM, devolve null.
 *
 * Com anúncio e sem `utm_campaign`, a campanha recebe o id da campanha (ou do
 * anúncio), como o clique-para-conversar faz com o título: é por `utm_campaign`
 * que a regra de primeiro toque sabe que o contato já tem origem.
 */
export function origemDoLead(dados: Dados): OrigemDoLead | null {
  const pessoa = blocoPessoa(dados);
  const utm = obj(dados.utm) ?? obj(pessoa.utm);
  const ad = obj(dados.ad) ?? obj(pessoa.ad);
  const fontesSoltas = [dados, pessoa === dados ? null : pessoa, obj(dados.custom_fields), obj(pessoa.custom_fields)];

  const campos: Dados = {};
  for (const nome of UTMS) {
    const valor = primeiroTexto([utm], [nome, `utm_${nome}`], MAX_UTM) ?? primeiroTexto(fontesSoltas, [`utm_${nome}`], MAX_UTM);
    if (valor) campos[`utm_${nome}`] = valor;
  }

  for (const [chave, nomes] of Object.entries(NOMES_DO_CLIQUE)) {
    const valor = primeiroTexto([utm, ...fontesSoltas], nomes, MAX_UTM);
    if (valor) campos[chave] = valor;
  }

  const idAnuncio = primeiroTexto([ad], ["ad_id", "adId", "id"], MAX_ID);
  const idCampanha = primeiroTexto([ad], ["campaign_id", "campaignId"], MAX_ID);
  const idConjunto = primeiroTexto([ad], ["adset_id", "adsetId", "ad_set_id", "adgroup_id", "adGroupId"], MAX_ID);
  const idFormulario = primeiroTexto([ad], ["form_id", "formId", "leadgen_form_id"], MAX_ID);
  const plataforma = normalizarPlataforma(ad?.platform ?? ad?.plataforma ?? ad?.network);
  const deAnuncio = !!(idAnuncio || idCampanha || idConjunto || idFormulario);

  if (deAnuncio) {
    if (idAnuncio) campos[CAMPO_ANUNCIO_ID] = idAnuncio;
    if (idCampanha) campos[CAMPO_ANUNCIO_CAMPANHA_ID] = idCampanha;
    if (idConjunto) campos[CAMPO_ANUNCIO_CONJUNTO_ID] = idConjunto;
    if (idFormulario) campos[CAMPO_ANUNCIO_FORMULARIO_ID] = idFormulario;
    if (plataforma) campos[CAMPO_ANUNCIO_PLATAFORMA] = plataforma;
    campos.utm_source ??= plataforma ?? "meta";
    campos.utm_campaign ??= idCampanha ?? idAnuncio ?? idConjunto ?? idFormulario;
  }

  if (!Object.keys(campos).length) return null;
  return { campos, deAnuncio, origem: deAnuncio ? origemDoAnuncio(plataforma) : null };
}

/** Só as chaves de origem de mídia de um custom_fields (o negócio herda estas do contato). */
export function camposDeOrigemDe(customFields: unknown): Dados {
  const cf = obj(customFields) ?? {};
  const chaves = new Set<string>(CHAVES_DE_ANUNCIO);
  return Object.fromEntries(Object.entries(cf).filter(([k, v]) => chaves.has(k) && v !== null && v !== undefined && v !== ""));
}

/**
 * Tira as chaves de origem de mídia de `custom_fields` (no topo e no bloco da
 * pessoa) antes do upsert genérico do contato. Elas entram só pela função do
 * banco, que respeita o primeiro toque; pelo caminho genérico uma UTM nova
 * preencheria chave vazia de um contato que já tem campanha e misturaria duas origens.
 */
export function semCamposDeOrigem(dados: Dados): Dados {
  const chaves = new Set<string>(CHAVES_DE_ANUNCIO);
  const limpar = (bloco: Dados): Dados => {
    const cf = obj(bloco.custom_fields);
    if (!cf) return bloco;
    return { ...bloco, custom_fields: Object.fromEntries(Object.entries(cf).filter(([k]) => !chaves.has(k))) };
  };
  const topo = limpar(dados);
  const pessoa = blocoPessoa(dados);
  if (pessoa === dados) return topo;
  const chaveDaPessoa = Object.keys(dados).find((k) => dados[k] === pessoa);
  return chaveDaPessoa ? { ...topo, [chaveDaPessoa]: limpar(pessoa) } : topo;
}
