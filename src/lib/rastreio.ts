/**
 * Rastreio de mídia de um contato ou negócio: as chaves que o formulário de
 * captura, o webhook de entrada e o clique em anúncio gravam em `custom_fields`
 * (CHAVES_DE_ANUNCIO em supabase/functions/_shared/anuncio.ts). A ordem daqui é
 * a ordem em que aparecem na ficha.
 */
const ROTULOS_DE_RASTREIO = [
  ["utm_source", "Fonte"],
  ["utm_medium", "Mídia"],
  ["utm_campaign", "Campanha"],
  ["utm_content", "Conteúdo"],
  ["utm_term", "Termo"],
  ["anuncio_id", "Anúncio"],
  ["anuncio_url", "Link do anúncio"],
  ["gclid", "Clique do Google (gclid)"],
  ["fbclid", "Clique da Meta (fbclid)"],
  ["ctwa_clid", "Clique no WhatsApp (ctwa_clid)"],
  ["referrer", "Site de onde veio"],
  ["landing_page", "Página de entrada"],
] as const;

export interface ItemDeRastreio {
  chave: string;
  rotulo: string;
  valor: string;
}

function textoDe(valor: unknown): string | null {
  if (typeof valor === "number" && Number.isFinite(valor)) return String(valor);
  if (typeof valor !== "string") return null;
  return valor.trim() || null;
}

/** O rastreio preenchido de um `custom_fields`, já com o rótulo da tela. */
export function itensDeRastreio(customFields: unknown): ItemDeRastreio[] {
  if (!customFields || typeof customFields !== "object" || Array.isArray(customFields)) return [];
  const campos = customFields as Record<string, unknown>;
  return ROTULOS_DE_RASTREIO.flatMap(([chave, rotulo]) => {
    const valor = textoDe(campos[chave]);
    return valor ? [{ chave, rotulo, valor }] : [];
  });
}
