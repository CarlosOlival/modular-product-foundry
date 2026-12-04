import type { Json } from "@/integrations/supabase/types";

export interface LeadsPorCampanha {
  campaign: string;
  count: number;
}

const MAXIMO_DE_CAMPANHAS = 10;

/**
 * Leads por campanha, a partir do `utm_campaign` em `custom_fields` (como os
 * formulários de captura e o anúncio do WhatsApp gravam). No clique em anúncio
 * a Meta não manda o nome da campanha: o valor é o título do anúncio, então
 * dois anúncios com o mesmo título somam. Só quem tem campanha entra; as dez
 * maiores aparecem, do maior para o menor.
 */
export function contarLeadsPorCampanha(contatos: { custom_fields: Json | null }[]): LeadsPorCampanha[] {
  const mapa = new Map<string, number>();
  for (const c of contatos) {
    const extras = c.custom_fields;
    if (!extras || typeof extras !== "object" || Array.isArray(extras)) continue;
    const campanha = extras.utm_campaign;
    if (typeof campanha !== "string" || !campanha.trim()) continue;
    const chave = campanha.trim();
    mapa.set(chave, (mapa.get(chave) ?? 0) + 1);
  }
  return [...mapa.entries()]
    .map(([campaign, count]) => ({ campaign, count }))
    .sort((a, b) => b.count - a.count || a.campaign.localeCompare(b.campaign))
    .slice(0, MAXIMO_DE_CAMPANHAS);
}
