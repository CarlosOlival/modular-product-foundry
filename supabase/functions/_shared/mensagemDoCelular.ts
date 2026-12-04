// Mensagem que a empresa enviou por fora do CRM (no celular ou no WhatsApp Web
// do número conectado). O provedor avisa de TODA mensagem enviada, inclusive as
// que o próprio CRM mandou: as regras daqui separam uma coisa da outra para a
// conversa mostrar o que saiu pelo celular sem duplicar o que saiu pelo CRM.

export type TipoDeMensagem = "text" | "audio" | "image" | "video" | "document";

export interface EcoDoProvedor {
  idNoProvedor: string | null;
  /** Provedor que identifica a mesma mensagem por mais de um id (Zernio: o dele e o da plataforma). */
  outrosIds?: readonly string[];
  texto: string;
  tipo: TipoDeMensagem;
}

/** Mensagem enviada há pouco na mesma conversa, como está gravada. */
export interface EnviadaRecente {
  id: string;
  content: string | null;
  type: string;
  provider_message_id: string | null;
}

export type DestinoDoEco =
  | { acao: "ignorar" }
  | { acao: "completar"; mensagemId: string }
  | { acao: "gravar" };

/**
 * Janela em que um envio do CRM ainda pode estar esperando o eco do provedor.
 * O eco chega em segundos; a folga cobre fila e reentrega.
 */
export const JANELA_DO_ECO_SEGUNDOS = 120;

/**
 * Espera antes de decidir. Quem envia pelo CRM grava a mensagem logo depois de o
 * provedor responder; o eco pode chegar nesse meio tempo e, sem a espera,
 * entraria como "do celular" e o envio do CRM bateria no id repetido.
 */
export const ESPERA_ANTES_DE_GRAVAR_MS = 4000;

const mesmoTexto = (a: string | null, b: string) => (a ?? "").trim() === b.trim();

/**
 * O que fazer com o aviso de mensagem enviada:
 * - já existe mensagem com esse id: foi o CRM que enviou e gravou, nada a fazer;
 * - existe envio recente do CRM sem id, com o mesmo texto (ou a mesma mídia):
 *   é o eco dele, e o id é completado em vez de nascer uma segunda mensagem;
 * - nenhum dos dois: foi digitada fora do CRM e entra na conversa.
 * Sem id do provedor não dá para garantir que não vai duplicar, então não grava.
 */
export function destinoDoEco(eco: EcoDoProvedor, recentes: readonly EnviadaRecente[]): DestinoDoEco {
  if (!eco.idNoProvedor) return { acao: "ignorar" };
  const ids = [eco.idNoProvedor, ...(eco.outrosIds ?? [])];
  if (recentes.some((m) => m.provider_message_id !== null && ids.includes(m.provider_message_id))) return { acao: "ignorar" };

  const semId = recentes.find((m) =>
    m.provider_message_id === null && m.type === eco.tipo
    && (eco.tipo === "text" ? mesmoTexto(m.content, eco.texto) : true)
  );
  return semId ? { acao: "completar", mensagemId: semId.id } : { acao: "gravar" };
}

// Conversa individual chega com o telefone ou com o identificador interno do
// WhatsApp (@lid); a mensagem recebida grava a conversa com o que vier antes do @.
const SUFIXOS_DE_CONVERSA_INDIVIDUAL = ["@s.whatsapp.net", "@lid"];

/** Identificador do outro lado. Grupo, status e canal não são conversa do CRM. */
export function telefoneDaConversa(remoteJid: string): string | null {
  const sufixo = SUFIXOS_DE_CONVERSA_INDIVIDUAL.find((s) => remoteJid.endsWith(s));
  return sufixo ? remoteJid.slice(0, -sufixo.length) || null : null;
}

export interface ConteudoEnviado {
  tipo: TipoDeMensagem;
  /** Texto ou legenda; vazio quando é só mídia. */
  texto: string;
  /** O que aparece na lista de conversas. */
  previa: string;
}

const TAMANHO_DA_PREVIA = 120;

// Mensagem temporária e de visualização única chegam dentro de um envelope.
const ENVELOPES = ["ephemeralMessage", "viewOnceMessage", "viewOnceMessageV2"];

function desembrulhar(message: Record<string, unknown>): Record<string, unknown> {
  const envelope = ENVELOPES.map((chave) => message[chave] as { message?: Record<string, unknown> } | undefined)
    .find((e) => e?.message);
  return envelope?.message ? desembrulhar(envelope.message) : message;
}

const ROTULO_DA_MIDIA: Record<Exclude<TipoDeMensagem, "text">, string> = {
  image: "📷 Foto", video: "🎥 Vídeo", document: "📎 Documento", audio: "🎤 Áudio",
};

/** Conteúdo já lido (tipo e texto ou legenda). Texto vazio sem mídia não é mensagem. */
export function conteudoEnviado(tipo: TipoDeMensagem, texto: string): ConteudoEnviado | null {
  if (texto.trim()) return { tipo, texto, previa: texto.slice(0, TAMANHO_DA_PREVIA) };
  return tipo === "text" ? null : { tipo, texto: "", previa: ROTULO_DA_MIDIA[tipo] };
}

const MIDIAS: ReadonlyArray<{ no: string; tipo: TipoDeMensagem; rotulo: string }> = [
  { no: "imageMessage", tipo: "image", rotulo: "📷 Foto" },
  { no: "videoMessage", tipo: "video", rotulo: "🎥 Vídeo" },
  { no: "documentMessage", tipo: "document", rotulo: "📎 Documento" },
  { no: "stickerMessage", tipo: "image", rotulo: "🈁 Figurinha" },
  { no: "audioMessage", tipo: "audio", rotulo: "🎤 Áudio" },
];

/**
 * Lê o conteúdo de uma mensagem no formato da Evolution. Devolve null para o
 * que não é mensagem de conversa (reação, enquete, apagar, aviso de protocolo).
 */
export function conteudoDaMensagemEnviada(recebida: Record<string, unknown>): ConteudoEnviado | null {
  const message = desembrulhar(recebida);
  const no = (chave: string) => message[chave] as Record<string, unknown> | undefined;
  const texto = typeof message.conversation === "string"
    ? message.conversation
    : String(no("extendedTextMessage")?.text ?? "");
  if (texto) return { tipo: "text", texto, previa: texto.slice(0, TAMANHO_DA_PREVIA) };

  const midia = MIDIAS.find((m) => no(m.no));
  if (!midia) return null;
  const legenda = String(no(midia.no)?.caption ?? "");
  return { tipo: midia.tipo, texto: legenda, previa: legenda ? legenda.slice(0, TAMANHO_DA_PREVIA) : midia.rotulo };
}

// ---------------------------------------------------------------------------
// Zernio e Meta: número com Coexistence (o mesmo número no aplicativo do
// WhatsApp Business e na API). Os dois avisam do que saiu pelo aplicativo.
// ---------------------------------------------------------------------------

/**
 * Idade máxima de uma mensagem enviada para entrar na conversa. Ao conectar o
 * número, o provedor pode entregar o histórico antigo do aplicativo; ele não é
 * conversa do CRM e bagunçaria a ordem das mensagens.
 */
export const IDADE_MAXIMA_DA_ENVIADA_HORAS = 24;
const MS_POR_HORA = 60 * 60 * 1000;

const MOTIVO_ANTIGA = "enviada antes da conexão (histórico antigo)";

/** Hora do envio em ISO, null quando o provedor não informa uma data válida. */
function horaDoEnvio(ms: number): string | null {
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

const antigaDemais = (enviadaEm: string | null, agora: number) =>
  enviadaEm !== null && agora - Date.parse(enviadaEm) > IDADE_MAXIMA_DA_ENVIADA_HORAS * MS_POR_HORA;

const ENVIOS_PELA_API = new Set(["api", "bulk-api"]);

export interface EnviadaNoZernio {
  /** O id da plataforma primeiro: é por ele que chegam os avisos de entrega e leitura. */
  ids: string[];
  texto: string;
  plataforma: string;
  origem: "celular" | null;
  enviadaEm: string | null;
  conversaNoZernio: string | null;
  /** Identificador do outro lado (no WhatsApp, o telefone sem o +). */
  participante: string | null;
}

/**
 * Lê o evento `message.sent` do Zernio. Devolve o motivo em texto quando não é
 * mensagem para a conversa.
 *
 * `sentVia` nulo no WhatsApp é o aplicativo do próprio WhatsApp (o celular).
 * Os demais valores são superfícies do Zernio (painel, automação): a mensagem
 * entra na conversa, mas sem o rótulo de celular.
 */
export function enviadaNoZernio(body: Record<string, unknown>, agora: number): EnviadaNoZernio | string {
  const message = (body.message ?? {}) as Record<string, unknown>;
  const conversation = (body.conversation ?? {}) as Record<string, unknown>;
  if (message.direction !== "outgoing") return "não é mensagem enviada";
  // Pela API quem envia é o CRM, que já grava os próprios envios (conversa,
  // campanha, template). O id e o texto do aviso nem sempre batem com o que foi
  // gravado, então reconhecer pelo remetente evita a mensagem em dobro.
  if (ENVIOS_PELA_API.has(String(message.sentVia))) return "enviada pela API (o CRM já registra)";

  const texto = (valor: unknown) => (typeof valor === "string" && valor ? valor : null);
  const ids = [texto(message.platformMessageId), texto(message.id)].filter((id): id is string => id !== null);
  if (ids.length === 0) return "enviada sem id do provedor";

  const enviadaEm = horaDoEnvio(Date.parse(String(message.sentAt ?? "")));
  if (antigaDemais(enviadaEm, agora)) return MOTIVO_ANTIGA;

  const plataforma = texto(message.platform) ?? "whatsapp";
  return {
    ids,
    texto: texto(message.text) ?? "",
    plataforma,
    origem: plataforma === "whatsapp" && (message.sentVia ?? null) === null ? "celular" : null,
    enviadaEm,
    conversaNoZernio: texto(conversation.id) ?? texto(message.conversationId),
    participante: texto(conversation.participantId)?.replace(/^\+/, "") ?? null,
  };
}

export interface EcoDaMeta {
  id: string;
  telefone: string;
  tipo: "text" | "audio";
  texto: string;
  /** Id da mídia na Meta, para baixar o áudio. */
  midiaId: string | null;
  enviadaEm: string | null;
}

/**
 * Lê um item de `message_echoes` (campo `smb_message_echoes` do webhook da
 * Meta): mensagem enviada pelo aplicativo do WhatsApp Business. Texto e áudio,
 * os mesmos tipos que o CRM lê nas mensagens recebidas pela Meta.
 */
export function ecoDaMeta(eco: Record<string, unknown>, agora: number): EcoDaMeta | string {
  const id = typeof eco.id === "string" && eco.id ? eco.id : null;
  if (!id) return "enviada sem id do provedor";
  const telefone = typeof eco.to === "string" && eco.to ? eco.to.replace(/^\+/, "") : null;
  if (!telefone) return "enviada sem destinatário";

  const enviadaEm = horaDoEnvio(Number(eco.timestamp) * 1000);
  if (antigaDemais(enviadaEm, agora)) return MOTIVO_ANTIGA;

  const texto = String((eco.text as { body?: unknown } | undefined)?.body ?? "");
  const midiaId = eco.type === "audio" ? String((eco.audio as { id?: unknown } | undefined)?.id ?? "") || null : null;
  if (midiaId) return { id, telefone, tipo: "audio", texto: "", midiaId, enviadaEm };
  if (texto) return { id, telefone, tipo: "text", texto, midiaId: null, enviadaEm };
  return "enviada sem texto nem áudio";
}
