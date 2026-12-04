// Origem do lead que chega ao WhatsApp por anúncio. A Meta manda o objeto
// `referral` na primeira mensagem de um clique em anúncio (click to WhatsApp);
// a Evolution expõe o mesmo dado como `contextInfo.externalAdReply`; o Zernio
// repassa o `referral` quando a plataforma o entrega (formato ainda não visto em
// payload real: só identificador forte conta). Aqui tudo vira um só formato e é
// gravado no contato e no negócio com as mesmas chaves de UTM dos formulários
// de captura, pela função do banco que faz o merge de forma atômica.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import type { Dados } from "./entradaPessoa.ts";

/** `contacts.source` de quem chegou por anúncio da Meta. */
export const ORIGEM_ANUNCIO = "meta_ads";

/** Limites do que entra em custom_fields (o mesmo teto dos formulários é 500). */
const MAX_TITULO = 500;
const MAX_ID = 100;
const MAX_CLID = 200;
const MAX_URL = 2000;

export interface OrigemDoAnuncio {
  /** "ad" (anúncio) ou "post" (publicação impulsionada), como a Meta nomeia. */
  tipo: string | null;
  idDoAnuncio: string | null;
  titulo: string | null;
  url: string | null;
  ctwaClid: string | null;
}

const obj = (v: unknown): Dados | null => (v && typeof v === "object" && !Array.isArray(v) ? v as Dados : null);

/** Só texto ou número, aparado e cortado; objeto, lista ou vazio viram null. */
export function curto(v: unknown, max: number): string | null {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const s = String(v).trim();
  return s ? s.slice(0, max) : null;
}

/** URL só http(s); qualquer outro esquema (javascript:, data:) é descartado. */
export function urlSegura(v: unknown): string | null {
  const s = curto(v, MAX_URL);
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:" ? s : null;
  } catch {
    return null;
  }
}

function montar(
  p: { tipo: unknown; id: unknown; titulo: unknown; url: unknown; ctwa: unknown },
  opcoes: { exigirIdentificador: boolean },
): OrigemDoAnuncio | null {
  const origem: OrigemDoAnuncio = {
    tipo: curto(p.tipo, MAX_ID)?.toLowerCase() ?? null,
    idDoAnuncio: curto(p.id, MAX_ID),
    titulo: curto(p.titulo, MAX_TITULO),
    url: urlSegura(p.url),
    ctwaClid: curto(p.ctwa, MAX_CLID),
  };
  const identificado = !!origem.idDoAnuncio || !!origem.ctwaClid;
  if (opcoes.exigirIdentificador) return identificado ? origem : null;
  return identificado || origem.titulo ? origem : null;
}

/** Meta Cloud API: `messages[].referral` só vem em clique de anúncio, então o título basta. */
export function anuncioDaMeta(msg: Dados): OrigemDoAnuncio | null {
  const r = obj(msg.referral);
  if (!r) return null;
  return montar(
    { tipo: r.source_type, id: r.source_id, titulo: r.headline ?? r.body, url: r.source_url, ctwa: r.ctwa_clid },
    { exigirIdentificador: false },
  );
}

/**
 * Evolution (Baileys): `message.<tipo>.contextInfo.externalAdReply`. O mesmo
 * objeto serve para prévia de link, então só vale com id do anúncio ou ctwaClid.
 * A mensagem citada fica em `contextInfo.quotedMessage` e não é lida.
 */
export function anuncioDaEvolution(message: Dados): OrigemDoAnuncio | null {
  const candidatos = [obj(message.contextInfo), ...Object.values(message).map((m) => obj(obj(m)?.contextInfo))];
  for (const ctx of candidatos) {
    const ad = obj(ctx?.externalAdReply);
    if (!ad) continue;
    const origem = montar(
      { tipo: ad.sourceType, id: ad.sourceId, titulo: ad.title ?? ad.body, url: ad.sourceUrl, ctwa: ad.ctwaClid },
      { exigirIdentificador: true },
    );
    if (origem) return origem;
  }
  return null;
}

/** Zernio: `referral` nos lugares onde costuma vir; identificador forte obrigatório. */
export function anuncioDoZernio(message: Dados): OrigemDoAnuncio | null {
  const r = obj(message.referral)
    ?? obj(obj(message.raw)?.referral)
    ?? obj(obj(message.metadata)?.referral)
    ?? obj(obj(message.context)?.referral);
  if (!r) return null;
  return montar({
    tipo: r.source_type ?? r.sourceType,
    id: r.source_id ?? r.sourceId ?? r.ad_id ?? r.adId,
    titulo: r.headline ?? r.title ?? r.body,
    url: r.source_url ?? r.sourceUrl,
    ctwa: r.ctwa_clid ?? r.ctwaClid,
  }, { exigirIdentificador: true });
}

/**
 * Ids do anúncio em custom_fields, um por chave, para quem soma por anúncio
 * (o Gestor de Tráfego Subido monta o extrato por anúncio, campanha e conjunto).
 * `utm_content` continua recebendo o id do anúncio no clique-para-conversar, por
 * compatibilidade, mas é texto livre nos formulários (nome do criativo): o id
 * confiável é `anuncio_id`. O clique-para-conversar da Meta só traz o id do
 * anúncio; campanha, conjunto e formulário chegam pelo lead.created do Subido.
 */
export const CAMPO_ANUNCIO_ID = "anuncio_id";
export const CAMPO_ANUNCIO_CAMPANHA_ID = "anuncio_campanha_id";
export const CAMPO_ANUNCIO_CONJUNTO_ID = "anuncio_conjunto_id";
export const CAMPO_ANUNCIO_FORMULARIO_ID = "anuncio_formulario_id";
export const CAMPO_ANUNCIO_PLATAFORMA = "anuncio_plataforma";

/**
 * Rastreio do clique que a página de captura manda junto das UTMs. São as mesmas
 * chaves que o formulário de captura grava (TRACKING_KEYS de formRules.ts, com
 * `page_url` guardado como `landing_page`).
 */
export const CHAVES_DE_CLIQUE = ["gclid", "fbclid", "referrer", "landing_page"] as const;

/**
 * Chaves de UTM como os formulários de captura gravam em custom_fields, mais
 * o rastreio do clique e as próprias do anúncio (ctwa_clid, anuncio_url e os ids
 * acima). A Meta não manda o nome da campanha: `utm_campaign` recebe o título do
 * anúncio (ou o id).
 */
export const CHAVES_DE_ANUNCIO = [
  "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "ctwa_clid", "anuncio_url", ...CHAVES_DE_CLIQUE,
  CAMPO_ANUNCIO_ID, CAMPO_ANUNCIO_CAMPANHA_ID, CAMPO_ANUNCIO_CONJUNTO_ID, CAMPO_ANUNCIO_FORMULARIO_ID, CAMPO_ANUNCIO_PLATAFORMA,
] as const;

export function camposDeOrigem(a: OrigemDoAnuncio): Dados {
  const campos: Dados = {
    utm_source: "meta",
    utm_medium: a.tipo === "post" ? "post" : "ctwa",
    utm_campaign: a.titulo ?? a.idDoAnuncio ?? "anúncio",
  };
  if (a.idDoAnuncio) {
    campos.utm_content = a.idDoAnuncio;
    campos[CAMPO_ANUNCIO_ID] = a.idDoAnuncio;
  }
  if (a.ctwaClid) campos.ctwa_clid = a.ctwaClid;
  if (a.url) campos.anuncio_url = a.url;
  return campos;
}

/** Contato novo: origem meta_ads e UTMs já na criação. Sem anúncio, devolve o que recebeu. */
export function novoContatoComAnuncio(base: Dados, a: OrigemDoAnuncio | null): Dados {
  if (!a) return base;
  return { ...base, source: ORIGEM_ANUNCIO, custom_fields: { ...(obj(base.custom_fields) ?? {}), ...camposDeOrigem(a) } };
}

/**
 * Contato que já existia: a função do banco grava a campanha só se o contato
 * ainda não tiver uma, sem apagar o que já estava em custom_fields, e troca a
 * origem só quando era a genérica do canal. Uma chamada, atômica.
 */
export async function registrarAnuncioNoContato(admin: SupabaseClient, orgId: string, contactId: string, a: OrigemDoAnuncio): Promise<void> {
  const { error } = await admin.rpc("contato_registra_anuncio", {
    p_org: orgId, p_contact: contactId, p_campos: camposDeOrigem(a), p_origem: ORIGEM_ANUNCIO,
  });
  if (error) console.error(`[anuncio] não deu para gravar a campanha no contato ${contactId}: ${error.message}`);
}

/** Negócio criado pela conversa: mesma regra, mais `origem` em custom_fields. */
export async function registrarAnuncioNoNegocio(admin: SupabaseClient, orgId: string, dealId: string, a: OrigemDoAnuncio): Promise<void> {
  const { error } = await admin.rpc("negocio_registra_anuncio", {
    p_org: orgId, p_deal: dealId, p_campos: camposDeOrigem(a), p_origem: ORIGEM_ANUNCIO,
  });
  if (error) console.error(`[anuncio] não deu para gravar a campanha no negócio ${dealId}: ${error.message}`);
}
