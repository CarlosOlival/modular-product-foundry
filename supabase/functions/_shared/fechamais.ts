// Conexão com o Fecha+ (proposta completa, com leitura rastreada e aceite) e,
// por ele, com o Assina.ai. Só o lado do Flow CRM: aqui se monta o pedido de
// proposta que o Fecha+ recebe em `proposal-inbound` e se decide a etapa
// seguinte quando o aceite volta. As chaves ficam no Vault da organização
// (serviços `fechamais_url` e `fechamais_api_key`, gravados pela tela).

import { urlPublicaHttps } from "./urlPublica.ts";

export const SERVICO_FECHAMAIS_URL = "fechamais_url";
export const SERVICO_FECHAMAIS_CHAVE = "fechamais_api_key";
export const EVENTO_PEDIDO_DE_PROPOSTA = "deal.proposal_requested";
/** Tempo máximo esperando o Fecha+ criar a proposta. */
export const TEMPO_LIMITE_MS = 15_000;

export interface ItemDoNegocio {
  name: string;
  quantity: number;
  unit_price: number;
  /** one_time, monthly, yearly, hourly */
  recurrence: string;
}

export interface PedidoDeProposta {
  event: typeof EVENTO_PEDIDO_DE_PROPOSTA;
  id: string;
  data: {
    deal: { id: string; title: string; value: number; currency: string; products: ItemDoNegocio[] };
    contact: { name: string; email: string | null; phone: string | null } | null;
    company: { name: string } | null;
    owner: { name: string | null; email: string | null } | null;
  };
}

export interface EntradaDoPedido {
  id: string;
  deal: { id: string; title: string; value: number; currency: string };
  itens: { quantity: number; unit_price: number; billing: string | null; product: { name: string; billing?: string | null } | null }[];
  contato: { first_name: string; last_name: string | null; email: string | null; whatsapp_phone: string | null; phone: string | null } | null;
  empresa: { name: string } | null;
  dono: { full_name: string | null; email: string | null } | null;
}

/** O corpo que o Fecha+ espera (contrato na revisão de lançamento). */
export function montarPedidoDeProposta(e: EntradaDoPedido): PedidoDeProposta {
  return {
    event: EVENTO_PEDIDO_DE_PROPOSTA,
    id: e.id,
    data: {
      deal: {
        id: e.deal.id,
        title: e.deal.title,
        value: Number(e.deal.value),
        currency: e.deal.currency,
        products: e.itens.map((i) => ({
          name: i.product?.name ?? "Item",
          quantity: Number(i.quantity),
          unit_price: Number(i.unit_price),
          recurrence: i.billing ?? i.product?.billing ?? "one_time",
        })),
      },
      contact: e.contato
        ? {
          name: [e.contato.first_name, e.contato.last_name].filter(Boolean).join(" ").trim(),
          email: e.contato.email,
          phone: e.contato.whatsapp_phone ?? e.contato.phone,
        }
        : null,
      company: e.empresa ? { name: e.empresa.name } : null,
      owner: e.dono ? { name: e.dono.full_name, email: e.dono.email } : null,
    },
  };
}

/** A URL cadastrada precisa ser https em host público (ver urlPublica.ts). */
export function urlDoFechaMaisValida(url: string | null | undefined): string | null {
  return urlPublicaHttps(url);
}

/** Resposta do Fecha+: `public_url` obrigatório e http(s); `proposal_id` opcional. */
export function lerRespostaDoFechaMais(corpo: unknown): { proposalId: string | null; publicUrl: string } | null {
  if (!corpo || typeof corpo !== "object") return null;
  const r = corpo as Record<string, unknown>;
  const url = urlDoFechaMaisValida(typeof r.public_url === "string" ? r.public_url : null);
  if (!url) return null;
  const id = typeof r.proposal_id === "string" ? r.proposal_id : typeof r.id === "string" ? r.id : null;
  return { proposalId: id, publicUrl: url };
}

export interface EtapaOrdenada {
  id: string;
  name?: string | null;
  order: number;
  win_probability?: number | null;
}

/** Etapa de desfecho (ganho, perdido, fechamento): o aceite não leva até lá; o contrato assinado leva. */
const ETAPA_FINAL = /ganh|perd|fechad|fechamento|conclu/i;
export function etapaFinal(e: EtapaOrdenada): boolean {
  return (e.win_probability ?? 0) >= 100 || (e.win_probability !== null && e.win_probability !== undefined && e.win_probability <= 0 && e.order > 0)
    || ETAPA_FINAL.test(e.name ?? "");
}

/** Etapa seguinte do mesmo funil, sem contar as finais; null quando não há para onde avançar. */
export function etapaSeguinte<T extends EtapaOrdenada>(etapasDoFunil: readonly T[], etapaAtualId: string | null): T | null {
  const ordenadas = [...etapasDoFunil].sort((a, b) => a.order - b.order);
  const i = ordenadas.findIndex((e) => e.id === etapaAtualId);
  const candidata = i < 0 ? ordenadas[0] : ordenadas[i + 1];
  if (!candidata || etapaFinal(candidata)) return null;
  return candidata;
}

/** Chave estável de idempotência: o mesmo negócio na mesma etapa gera a mesma proposta no Fecha+. */
export function chaveDePedido(dealId: string, stageId: string | null): string {
  return `${dealId}:${stageId ?? "sem-etapa"}`;
}

/** Proposta já pedida há pouco: reaproveita o link em vez de criar outra. */
export const REUSO_DA_PROPOSTA_MS = 10 * 60 * 1000;
export function propostaRecente(extras: Record<string, unknown> | null, agora: number): { public_url: string; proposal_id: string | null } | null {
  const p = extras?.proposta_fechamais;
  if (!p || typeof p !== "object" || Array.isArray(p)) return null;
  const r = p as Record<string, unknown>;
  const enviada = typeof r.enviada_em === "string" ? Date.parse(r.enviada_em) : NaN;
  const url = typeof r.public_url === "string" ? urlDoFechaMaisValida(r.public_url) : null;
  if (!url || !Number.isFinite(enviada) || agora - enviada > REUSO_DA_PROPOSTA_MS) return null;
  return { public_url: url, proposal_id: typeof r.proposal_id === "string" ? r.proposal_id : null };
}
