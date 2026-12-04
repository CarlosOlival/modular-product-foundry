import type { ProductBilling } from "@/lib/produtos";
import type { TemplateContext } from "@/lib/templates";

/**
 * Proposta simples a partir do negócio (recurso 4 da revisão de lançamento).
 * Regras puras: etapa de proposta, linhas e totais, validade e texto de envio.
 * A versão completa (leitura rastreada, aceite, assinatura) é a conexão com o
 * Fecha+ e o Assina.ai; esta serve para orçamento rápido em PDF.
 */

export const VALIDADE_PADRAO_DIAS = 15;

export const CONDICOES_PADRAO =
  "Valores em reais, válidos até a data indicada. Pagamento conforme combinado com {{contact.first_name}}. " +
  "Esta proposta não tem valor de contrato; o contrato segue depois do aceite.";

/** Nome de etapa que o CRM entende como "proposta enviada" (palavra inteira). */
const ETAPA_DE_PROPOSTA = /\b(proposta|or[cç]amento)\b/i;
/** "Proposta recusada", "Pós-proposta", "Aceite de proposta" não são a etapa de envio. */
const NAO_E_ENVIO = /aceit|recus|perd|p[oó]s[\s-]|ganh|fech/i;
const VALIDADE_MAXIMA_DIAS = 365;
const EMAIL_VALIDO = /^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/;

export interface EtapaMinima {
  id: string;
  name: string;
  order: number;
}

/** A etapa do funil marcada como proposta: a primeira cujo nome fala em proposta ou orçamento. */
export function etapaDeProposta<T extends EtapaMinima>(etapas: T[] | null | undefined): T | null {
  return [...(etapas ?? [])].sort((a, b) => a.order - b.order)
    .find((e) => ETAPA_DE_PROPOSTA.test(e.name) && !NAO_E_ENVIO.test(e.name)) ?? null;
}

/** Só anda para a frente: negócio antes da etapa de proposta vai para ela; quem já passou não volta. */
export function deveMoverParaProposta(etapaAtual: EtapaMinima | null, etapaProposta: EtapaMinima | null): boolean {
  if (!etapaProposta) return false;
  if (!etapaAtual) return true;
  return etapaAtual.order < etapaProposta.order;
}

export interface ItemDaProposta {
  nome: string;
  descricao: string | null;
  quantidade: number;
  precoUnitario: number;
  /** Valor fora da lista cai em cobrança única. */
  cobranca: ProductBilling | string | null;
  /** Taxa de adesão do produto, por unidade. */
  adesaoUnitaria: number;
  /** Moeda do produto; a página usa a do negócio quando não vier. */
  moeda?: string | null;
}

export interface LinhaDaProposta extends ItemDaProposta {
  subtotal: number;
  adesao: number;
}

export interface TotaisDaProposta {
  linhas: LinhaDaProposta[];
  /** Cobrança única mais adesões: o que se paga na contratação. */
  aVista: number;
  adesoes: number;
  /** Só os itens mensais, como são cobrados (sem converter o anual). */
  mensal: number;
  /** Só os itens anuais. */
  anual: number;
  porHora: number;
  /** Soma de tudo o que está na tabela; serve para comparar com o valor do negócio. */
  somaDosItens: number;
}

/**
 * Cada forma de cobrança soma só o que é dela: um plano anual aparece como anual,
 * nunca convertido em "por mês" (o cliente não paga por mês). Cobrança
 * desconhecida ou vazia é cobrança única.
 */
export function totaisDaProposta(itens: ItemDaProposta[]): TotaisDaProposta {
  const linhas = itens.map((i) => ({ ...i, subtotal: i.quantidade * i.precoUnitario, adesao: i.quantidade * i.adesaoUnitaria }));
  const t = { aVista: 0, mensal: 0, anual: 0, porHora: 0 };
  for (const l of linhas) {
    if (l.cobranca === "monthly") t.mensal += l.subtotal;
    else if (l.cobranca === "yearly") t.anual += l.subtotal;
    else if (l.cobranca === "hourly") t.porHora += l.subtotal;
    else t.aVista += l.subtotal;
  }
  const adesoes = linhas.reduce((s, l) => s + l.adesao, 0);
  const aVista = t.aVista + adesoes;
  return { linhas, aVista, adesoes, mensal: t.mensal, anual: t.anual, porHora: t.porHora, somaDosItens: aVista + t.mensal + t.anual + t.porHora };
}

/** Data limite da proposta, a partir da emissão. Dias inválidos caem no padrão; o teto é um ano. */
export function validadeAte(emissao: Date, dias: number): Date {
  const n = Number.isFinite(dias) && dias >= 1 ? Math.min(Math.round(dias), VALIDADE_MAXIMA_DIAS) : VALIDADE_PADRAO_DIAS;
  const d = new Date(emissao);
  d.setDate(d.getDate() + n);
  return d;
}

/** Número curto da proposta: o começo do id do negócio, bom para citar por telefone. */
export function numeroDaProposta(dealId: string): string {
  return dealId.replace(/-/g, "").slice(0, 8).toUpperCase();
}

/** Contexto para as variáveis do modelo, no mesmo formato dos modelos de e-mail. */
export function contextoDaProposta(d: {
  title: string;
  contact: { first_name: string; last_name: string | null; email: string | null } | null;
  company: { name: string } | null;
}): TemplateContext {
  return { contact: d.contact, company: d.company, deal: { title: d.title } };
}

/** Mensagem curta para mandar junto do PDF, pelo WhatsApp ou e-mail. */
export function textoDeEnvio(p: { primeiroNome: string | null; empresa: string; titulo: string; validade: Date; formatarData: (d: Date) => string }): string {
  const saudacao = p.primeiroNome ? `Olá, ${p.primeiroNome}!` : "Olá!";
  return `${saudacao} Segue a proposta da ${p.empresa} para ${p.titulo}, válida até ${p.formatarData(p.validade)}. Qualquer dúvida é só responder por aqui.`;
}

/**
 * Link do WhatsApp para o número do contato, com a mensagem pronta; null sem
 * telefone. Número com 10 ou 11 dígitos é tratado como brasileiro (ganha o 55);
 * número estrangeiro precisa vir com o DDI.
 */
export function linkDoWhatsapp(telefone: string | null | undefined, texto: string): string | null {
  const digitos = (telefone ?? "").replace(/\D/g, "");
  if (digitos.length < 10) return null;
  const comDdi = digitos.length <= 11 ? `55${digitos}` : digitos;
  return `https://wa.me/${comDdi}?text=${encodeURIComponent(texto)}`;
}

/** E-mail vem de formulário e importação (dado externo): só endereço válido, codificado, entra no mailto. */
export function linkDoEmail(email: string | null | undefined, assunto: string, texto: string): string | null {
  const e = email?.trim();
  if (!e || !EMAIL_VALIDO.test(e)) return null;
  return `mailto:${encodeURIComponent(e)}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(texto)}`;
}
