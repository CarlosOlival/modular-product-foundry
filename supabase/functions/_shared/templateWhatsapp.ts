// Templates do WhatsApp oficial (Meta e Zernio): leitura, validação e envio.
//
// Usado por message-templates (listar/criar), ai-outreach (abordagem ativa) e
// send-template-message (atendente retomando conversa fora da janela de 24h).
//
// PADRAO_VARIAVEL e renderTemplate existem também em src/lib/templateWhatsapp.ts
// (a tela monta a prévia). O teste do front compara os dois padrões.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { contasDaOrg, type ContaCanal } from "./canal.ts";

const PADRAO_VARIAVEL = /\{\{\s*(\d+)\s*\}\}/g;

export const GRAPH_VERSION = "v21.0";
export const ZERNIO_API = "https://zernio.com/api/v1";

/** Limite da Meta para o corpo de um template já com as variáveis. */
const MAX_VARIAVEL = 1024;

export type ProvedorOficial = "meta_official" | "zernio";

export interface TemplateNormalizado {
  id: string | null;
  name: string;
  status: string;
  category: string;
  language: string;
  body_text: string;
  /** Quantas variáveis o corpo espera: o envio precisa entregar exatamente isso. */
  param_count: number;
  /** Botões do template (resposta rápida, link e telefone). */
  buttons: BotaoDoTemplate[];
}

/** Extrai o texto do componente BODY, aceitando o type em maiúsculas ou minúsculas. */
function corpoDe(components: unknown): string {
  const lista = Array.isArray(components) ? components : [];
  const body = lista.find(
    (c) => String((c as { type?: string })?.type ?? "").toLowerCase() === "body",
  ) as { text?: string } | undefined;
  return body?.text ?? "";
}

/** Conta placeholders posicionais distintos ({{1}}, {{2}}, ...) no corpo. */
export function contarParametros(texto: string): number {
  return new Set([...texto.matchAll(PADRAO_VARIAVEL)].map((m) => Number(m[1]))).size;
}

// ---- Botões ----
//
// Três tipos, os que a Meta e o Zernio aceitam em template comum: resposta
// rápida (o clique volta como mensagem do cliente), link e telefone. A Meta
// espera os tipos em maiúsculas e o Zernio em minúsculas; aqui dentro é sempre
// maiúsculas, e a caixa é aplicada só na hora de montar o pedido.
// As mesmas regras estão em src/lib/botoesDoTemplate.ts (a tela valida antes).

export type TipoDeBotao = "QUICK_REPLY" | "URL" | "PHONE_NUMBER";

export interface BotaoDoTemplate {
  type: TipoDeBotao;
  text: string;
  url?: string;
  phone_number?: string;
}

const TIPOS_DE_BOTAO: readonly TipoDeBotao[] = ["QUICK_REPLY", "URL", "PHONE_NUMBER"];

/** Limites da Meta para botões de template. */
export const MAX_BOTOES = 10;
export const MAX_BOTOES_DE_LINK = 2;
export const MAX_BOTOES_DE_TELEFONE = 1;
export const MAX_TEXTO_DO_BOTAO = 25;
export const MAX_LINK_DO_BOTAO = 2000;
/** Limites da Meta para o corpo e o rodapé do template. */
export const MAX_CORPO_DO_TEMPLATE = 1024;
export const MAX_RODAPE_DO_TEMPLATE = 60;

const TELEFONE_INTERNACIONAL = /^\+\d{8,15}$/;

const texto = (valor: unknown) => (typeof valor === "string" ? valor.trim() : "");

function botaoDe(b: Record<string, unknown>): BotaoDoTemplate {
  const type = texto(b.type).toUpperCase() as TipoDeBotao;
  return {
    type,
    text: texto(b.text),
    ...(type === "URL" ? { url: texto(b.url) } : {}),
    ...(type === "PHONE_NUMBER" ? { phone_number: texto(b.phone_number) } : {}),
  };
}

const ehObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/**
 * Botões do pedido da tela. Formato errado é recusado, não descartado: criar o
 * template sem os botões que a pessoa montou seria um sucesso falso.
 */
export function lerBotoes(brutos: unknown): { botoes: BotaoDoTemplate[] } | { erro: string } {
  if (brutos === undefined || brutos === null) return { botoes: [] };
  if (!Array.isArray(brutos) || !brutos.every(ehObjeto) || brutos.some((b) => typeof b.text !== "string")) {
    return { erro: "Os botões do template vieram num formato inválido." };
  }
  return { botoes: brutos.map(botaoDe) };
}

/** Botões de um template lido do provedor, de qualquer tipo: a lista mostra o que existe. */
function botoesDe(components: unknown): BotaoDoTemplate[] {
  const lista = Array.isArray(components) ? components : [];
  const grupo = lista.find(
    (c) => String((c as { type?: string })?.type ?? "").toLowerCase() === "buttons",
  ) as { buttons?: unknown } | undefined;
  return (Array.isArray(grupo?.buttons) ? grupo.buttons : []).filter(ehObjeto).map(botaoDe);
}

/**
 * O template tem botão que precisa de valor na hora do envio (link com
 * variável, cupom, código, fluxo)? O CRM envia só botões fixos: mandar um
 * destes sem o valor é recusado pelo provedor.
 */
export function temBotaoQueOCrmNaoEnvia(botoes: readonly BotaoDoTemplate[]): boolean {
  return botoes.some((b) => !TIPOS_DE_BOTAO.includes(b.type) || (b.url ?? "").includes("{{"));
}

/** Motivo que impede criar o template com estes botões, ou null quando está tudo certo. */
export function validarBotoes(botoes: readonly BotaoDoTemplate[]): string | null {
  if (botoes.some((b) => !TIPOS_DE_BOTAO.includes(b.type))) return "Tipo de botão inválido.";
  if (botoes.some((b) => !b.text.trim())) return "Todo botão precisa de um texto.";
  if (botoes.some((b) => b.text.trim().length > MAX_TEXTO_DO_BOTAO)) {
    return `O texto do botão pode ter até ${MAX_TEXTO_DO_BOTAO} caracteres.`;
  }
  const textos = botoes.map((b) => b.text.trim().toLowerCase());
  if (new Set(textos).size !== textos.length) return "Dois botões não podem ter o mesmo texto.";
  if (botoes.length > MAX_BOTOES) return `O template pode ter até ${MAX_BOTOES} botões.`;

  const links = botoes.filter((b) => b.type === "URL");
  if (links.some((b) => !/^https:\/\/\S+$/.test(b.url ?? ""))) return "O link do botão precisa começar com https://.";
  if (links.some((b) => (b.url ?? "").includes("{{"))) return "O link do botão não pode ter variável.";
  if (links.some((b) => (b.url ?? "").length > MAX_LINK_DO_BOTAO)) return `O link do botão pode ter até ${MAX_LINK_DO_BOTAO} caracteres.`;
  if (links.length > MAX_BOTOES_DE_LINK) return `O template pode ter até ${MAX_BOTOES_DE_LINK} botões de link.`;

  const telefones = botoes.filter((b) => b.type === "PHONE_NUMBER");
  if (telefones.some((b) => !TELEFONE_INTERNACIONAL.test(b.phone_number ?? ""))) {
    return "O telefone do botão precisa estar no formato +5511999990000.";
  }
  if (telefones.length > MAX_BOTOES_DE_TELEFONE) return `O template pode ter só ${MAX_BOTOES_DE_TELEFONE} botão de telefone.`;
  return null;
}

/**
 * Componente de botões do pedido de criação, ou null sem botões. A Meta pede
 * as respostas rápidas juntas e os botões de link e telefone juntos, sem
 * intercalar: as respostas rápidas vão primeiro.
 */
export function componenteDeBotoes(
  botoes: readonly BotaoDoTemplate[], caixa: "upper" | "lower",
): Record<string, unknown> | null {
  if (botoes.length === 0) return null;
  const t = (s: string) => (caixa === "upper" ? s.toUpperCase() : s.toLowerCase());
  const emOrdem = [...botoes.filter((b) => b.type === "QUICK_REPLY"), ...botoes.filter((b) => b.type !== "QUICK_REPLY")];
  return {
    type: t("buttons"),
    buttons: emOrdem.map((b) => ({
      type: t(b.type),
      text: b.text.trim(),
      ...(b.type === "URL" ? { url: b.url } : {}),
      ...(b.type === "PHONE_NUMBER" ? { phone_number: b.phone_number } : {}),
    })),
  };
}

export function normalizarTemplate(raw: Record<string, unknown>): TemplateNormalizado {
  const corpo = corpoDe(raw.components);
  return {
    id: (raw.id as string) ?? null,
    name: String(raw.name ?? ""),
    status: String(raw.status ?? "UNKNOWN").toUpperCase(),
    category: String(raw.category ?? "").toUpperCase(),
    language: String(raw.language ?? ""),
    body_text: corpo,
    param_count: contarParametros(corpo),
    buttons: botoesDe(raw.components),
  };
}

/** Texto final do template com os valores no lugar das variáveis. */
export function renderTemplate(corpo: string, parametros: string[]): string {
  return corpo.replace(PADRAO_VARIAVEL, (_m, numero: string) => parametros[Number(numero) - 1] ?? "");
}

/** Motivo da recusa em linguagem de quem atende, ou null quando pode enviar. */
export function validarParametros(template: TemplateNormalizado, parametros: string[]): string | null {
  if (template.status !== "APPROVED") return "Este template ainda não foi aprovado pelo WhatsApp.";
  if (temBotaoQueOCrmNaoEnvia(template.buttons)) {
    return "Este template tem botão com valor variável (link, cupom ou código), que o CRM ainda não envia.";
  }
  if (parametros.length !== template.param_count) {
    return `O template espera ${template.param_count} variável(is) e foram enviadas ${parametros.length}.`;
  }
  if (parametros.some((p) => !p.trim())) return "Preencha todas as variáveis do template.";
  if (parametros.some((p) => /[\r\n\t]/.test(p))) return "As variáveis não podem ter quebra de linha.";
  if (parametros.some((p) => p.length > MAX_VARIAVEL)) return "Variável longa demais para o WhatsApp.";
  return null;
}

/** Resolve a conta de WhatsApp conectada no Zernio (accountId é obrigatório na API). */
export async function zernioWhatsAppAccountId(apiKey: string, profileId: string): Promise<string | null> {
  const url = new URL(`${ZERNIO_API}/accounts`);
  url.searchParams.set("profileId", profileId);
  url.searchParams.set("platform", "whatsapp");
  url.searchParams.set("status", "connected");
  const resp = await fetch(url.toString(), { headers: { Authorization: `Bearer ${apiKey}` } });
  if (!resp.ok) return null;
  const data = await resp.json().catch(() => ({}));
  const accounts = (data.accounts ?? []) as { _id?: string; isActive?: boolean }[];
  const account = accounts.find((a) => a.isActive) ?? accounts[0];
  return account?._id ?? null;
}

export interface CanalOficial {
  provider: string;
  meta?: { phone_number_id: string; access_token: string };
  /** account_id preenchido = conta de canal conhecida; sem ele, resolve pela plataforma. */
  zernio?: { api_key: string; profile_id: string; account_id?: string | null };
}

/** Credenciais oficiais de uma conta de canal, no formato que o envio de template usa. */
export function canalOficialDaConta(conta: ContaCanal): CanalOficial {
  return {
    provider: conta.provider,
    meta: conta.meta ?? undefined,
    zernio: conta.zernio ?? undefined,
  };
}

export interface AcessoAosTemplates {
  canal: CanalOficial;
  listUrl: string;
  createUrl: string;
  headers: Record<string, string>;
  extraCreateFields: Record<string, unknown>;
  /** A Meta espera os tipos de componente em maiúsculas; o Zernio, em minúsculas. */
  componentCase: "upper" | "lower";
}

/**
 * Credenciais e endereços de template do provedor oficial. Com `conta` (a conta
 * de canal da conversa), usa as credenciais dela; sem conta, a primeira conta
 * ativa do provedor na organização.
 */
export async function acessoAosTemplates(
  admin: SupabaseClient, orgId: string, provider: ProvedorOficial, conta: ContaCanal | null = null,
): Promise<AcessoAosTemplates | { erro: string }> {
  const escolhida = conta && conta.provider === provider
    ? conta
    : (await contasDaOrg(admin, orgId, { provider, channel: "whatsapp" }))[0] ?? null;

  if (provider === "meta_official") {
    const meta = escolhida?.meta;
    if (!meta) return { erro: "Nenhuma instância Meta ativa." };

    const base = `https://graph.facebook.com/${GRAPH_VERSION}/${meta.business_account_id}/message_templates`;
    return {
      canal: {
        provider,
        meta: { phone_number_id: meta.phone_number_id, access_token: meta.access_token },
      },
      listUrl: `${base}?limit=100`,
      createUrl: base,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${meta.access_token}` },
      extraCreateFields: {},
      componentCase: "upper",
    };
  }

  const zernio = escolhida?.zernio;
  if (!zernio) return { erro: "Zernio não configurado para esta organização." };

  const accountId = zernio.account_id ?? await zernioWhatsAppAccountId(zernio.api_key, zernio.profile_id);
  if (!accountId) return { erro: "Nenhuma conta de WhatsApp conectada no Zernio." };

  return {
    canal: {
      provider,
      zernio: { api_key: zernio.api_key, profile_id: zernio.profile_id, account_id: accountId },
    },
    listUrl: `${ZERNIO_API}/whatsapp/templates?accountId=${encodeURIComponent(accountId)}`,
    createUrl: `${ZERNIO_API}/whatsapp/templates`,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${zernio.api_key}` },
    extraCreateFields: { accountId },
    componentCase: "lower",
  };
}

/** Lê os templates direto do provedor (não há cópia no banco). */
export async function listarTemplates(
  acesso: AcessoAosTemplates,
): Promise<{ templates: TemplateNormalizado[] } | { erro: string }> {
  const resp = await fetch(acesso.listUrl, { headers: acesso.headers });
  if (!resp.ok) {
    const text = await resp.text();
    return { erro: `Falha ao listar templates: ${text.slice(0, 200)}` };
  }
  const data = await resp.json().catch(() => ({}));
  // Meta devolve em `data`; Zernio, em `templates`.
  const raw = (data.templates ?? data.data ?? []) as Record<string, unknown>[];
  return { templates: raw.map(normalizarTemplate) };
}

export interface TemplateEscolhido {
  nome: string;
  idioma: string;
}

export function corpoMeta(telefone: string, template: TemplateEscolhido, params: string[]) {
  return {
    messaging_product: "whatsapp",
    to: telefone,
    type: "template",
    template: {
      name: template.nome,
      language: { code: template.idioma },
      ...(params.length > 0
        ? { components: [{ type: "body", parameters: params.map((v) => ({ type: "text", text: v })) }] }
        : {}),
    },
  };
}

export function corpoZernio(accountId: string, telefone: string, template: TemplateEscolhido, params: string[]) {
  return {
    accountId,
    participantId: telefone,
    templateName: template.nome,
    templateLanguage: template.idioma,
    ...(params.length > 0 ? { templateParams: params } : {}),
  };
}

export interface EnvioDeTemplate {
  ok: boolean;
  providerMessageId: string | null;
  providerConversationId: string | null;
  motivo?: string;
}

const falha = (motivo: string): EnvioDeTemplate => ({
  ok: false, providerMessageId: null, providerConversationId: null, motivo,
});

/** Entrega um template aprovado pelo canal oficial. No Zernio abre (ou reusa) a conversa. */
export async function enviarTemplate(
  canal: CanalOficial, telefone: string, template: TemplateEscolhido, params: string[],
): Promise<EnvioDeTemplate> {
  if (canal.provider === "meta_official" && canal.meta) {
    const resp = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${canal.meta.phone_number_id}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${canal.meta.access_token}` },
      body: JSON.stringify(corpoMeta(telefone, template, params)),
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      return falha(err?.error?.error_user_msg ?? err?.error?.message ?? `Meta respondeu ${resp.status}`);
    }
    const result = await resp.json().catch(() => ({}));
    return { ok: true, providerMessageId: result?.messages?.[0]?.id ?? null, providerConversationId: null };
  }

  if (canal.provider === "zernio" && canal.zernio) {
    const accountId = canal.zernio.account_id ?? await zernioWhatsAppAccountId(canal.zernio.api_key, canal.zernio.profile_id);
    if (!accountId) return falha("nenhuma conta de WhatsApp conectada no Zernio");
    const resp = await fetch(`${ZERNIO_API}/inbox/conversations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${canal.zernio.api_key}` },
      body: JSON.stringify(corpoZernio(accountId, telefone, template, params)),
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      return falha(typeof err?.error === "string" ? err.error : `Zernio respondeu ${resp.status}`);
    }
    const result = await resp.json().catch(() => ({}));
    const conversa = result?.conversation ?? result;
    return {
      ok: true,
      providerMessageId: result?.message?._id ?? result?.messageId ?? null,
      providerConversationId: conversa?._id ?? conversa?.id ?? result?.conversationId ?? null,
    };
  }

  return falha("canal sem envio de template");
}
