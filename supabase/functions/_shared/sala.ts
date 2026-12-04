// Regras puras da sala de reunião por vídeo (recurso 5, etapas 1 e 2).
//
// POR QUE ISSO EXISTE: no BriefBot, de onde a sala foi portada, qualquer um
// que soubesse o id da reunião entrava com permissão de publicar, sem checar
// status nem validade. Aqui o convidado só entra com um convite próprio:
// 32 bytes aleatórios que viajam na URL, guardados no banco só como hash
// SHA-256, com validade e comparação em tempo constante. Tudo que decide
// "pode entrar?" está neste arquivo, sem rede, para ser testado.

import { iguais } from "./seguranca.ts";

export type StatusSala = "scheduled" | "lobby" | "live" | "ended";

export const STATUS_SALA: readonly StatusSala[] = ["scheduled", "lobby", "live", "ended"];

/** O convite vale até 1 h depois do fim previsto da reunião. */
export const VALIDADE_APOS_FIM_MS = 60 * 60 * 1000;
/** Sala sem reunião marcada (criada pelo negócio): 3 h a partir da criação. */
export const VALIDADE_SEM_REUNIAO_MS = 3 * 60 * 60 * 1000;
/**
 * Duração do token do LiveKit: só o bastante para entrar. Quem sai e volta pede
 * outro à function, que confere de novo status, convite e carteira; um token
 * antigo não reabre sala encerrada nem traz de volta quem foi removido.
 */
export const TTL_TOKEN_SEGUNDOS = 15 * 60;
/** Teto de convidados esperando ao mesmo tempo: um link vazado não lota a sala. */
export const MAXIMO_NA_ESPERA = 8;
/** Identidade de convidado no LiveKit: nunca colide com usuário (user-<id>). */
export const PREFIXO_CONVIDADO = "guest-";
export const PREFIXO_MEMBRO = "user-";
export const TAMANHO_MAX_NOME = 80;
const BYTES_DO_CONVITE = 32;

export type MotivoRecusa = "sem_convite" | "invalido" | "vencido" | "encerrada";

/**
 * Quando o convite vence: fim previsto + 1 h, ou criação + 3 h sem reunião.
 * Reunião que já passou ainda ganha a janela de 1 h a partir de agora: o
 * anfitrião pode abrir a sala atrasado sem o convite nascer vencido.
 */
export function validadeDoConvite(fimPrevisto: string | null | undefined, agora: Date = new Date()): Date {
  const fim = fimPrevisto ? new Date(fimPrevisto) : null;
  if (fim && !Number.isNaN(fim.getTime())) {
    return new Date(Math.max(fim.getTime(), agora.getTime()) + VALIDADE_APOS_FIM_MS);
  }
  return new Date(agora.getTime() + VALIDADE_SEM_REUNIAO_MS);
}

function base64url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Token do convite: 32 bytes aleatórios em base64url (43 caracteres). */
export function gerarConvite(): string {
  const bytes = new Uint8Array(BYTES_DO_CONVITE);
  crypto.getRandomValues(bytes);
  return base64url(bytes);
}

/** Forma aceita na URL /r/:token. Rejeita cedo o que não parece convite. */
export function formatoDeConvite(token: unknown): token is string {
  return typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);
}

/** Só o hash vai para o banco; o token em claro aparece uma vez para o anfitrião. */
export async function hashConvite(token: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export interface EntradaConvite {
  hashGuardado: string | null | undefined;
  hashRecebido: string;
  expiraEm: string | null | undefined;
  status: string;
  agora?: Date;
}

/**
 * A regra de entrada do convidado: hash igual (tempo constante), sala não
 * encerrada, convite não cancelado (validade nula = revogado) e não vencido.
 * A ordem dá a mensagem certa: "encerrada" vence "cancelado", que vence "vencido".
 */
export function conviteValido(e: EntradaConvite): { ok: true } | { ok: false; motivo: MotivoRecusa } {
  if (!e.hashGuardado || !iguais(e.hashGuardado, e.hashRecebido)) return { ok: false, motivo: "invalido" };
  if (e.status === "ended") return { ok: false, motivo: "encerrada" };
  if (!e.expiraEm) return { ok: false, motivo: "sem_convite" };
  const agora = (e.agora ?? new Date()).getTime();
  const expira = new Date(e.expiraEm).getTime();
  if (Number.isNaN(expira) || expira <= agora) return { ok: false, motivo: "vencido" };
  return { ok: true };
}

export const MENSAGEM_RECUSA: Record<MotivoRecusa, string> = {
  sem_convite: "Este convite foi cancelado pelo anfitrião.",
  invalido: "Convite não encontrado. Confira o link que você recebeu.",
  vencido: "Este convite venceu. Peça um link novo a quem marcou a reunião.",
  encerrada: "Esta reunião já foi encerrada.",
};

/** Nome que o convidado digita: aparado, sem caracteres de controle, 2 a 80 caracteres. */
export function nomeDeConvidado(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  // Tira caracteres de controle de propósito (nome que aparece na sala).
  // deno-lint-ignore no-control-regex
  const limpo = valor.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim(); // eslint-disable-line no-control-regex
  if (limpo.length < 2 || limpo.length > TAMANHO_MAX_NOME) return null;
  return limpo;
}

export function identidadeConvidado(): string {
  return `${PREFIXO_CONVIDADO}${crypto.randomUUID()}`;
}

export function identidadeMembro(userId: string): string {
  return `${PREFIXO_MEMBRO}${userId}`;
}

export function ehConvidado(identity: string): boolean {
  return identity.startsWith(PREFIXO_CONVIDADO);
}

/** Nome da sala no LiveKit: um por meeting_rooms.id, nunca reaproveitado. */
export function nomeDaSala(meetingRoomId: string): string {
  return `crm-${meetingRoomId}`;
}

/** Membro da organização entra enquanto a sala não foi encerrada. */
export function membroPodeEntrar(status: string): boolean {
  return status !== "ended";
}

/**
 * Status da sala depois de alguém entrar: o anfitrião abre a sala ("live");
 * membro e convidado não mudam nada. Sala encerrada não volta.
 */
export function statusAoEntrar(status: StatusSala, ehAnfitriao: boolean): StatusSala {
  if (status === "ended") return "ended";
  return ehAnfitriao ? "live" : status;
}

/** Metadata do participante no LiveKit: diz se ainda espera o anfitrião admitir. */
export function metadataParticipante(aguardando: boolean): string {
  return JSON.stringify({ aguardando });
}

export function aguardandoNaMetadata(metadata: string | null | undefined): boolean {
  if (!metadata) return false;
  try {
    const lido = JSON.parse(metadata) as { aguardando?: unknown };
    return lido?.aguardando === true;
  } catch {
    return false;
  }
}

/** O módulo é desligado por padrão: só `true` explícito em organizations.modulos liga. */
export function moduloSalaLigado(modulos: unknown): boolean {
  if (typeof modulos !== "object" || modulos === null || Array.isArray(modulos)) return false;
  return (modulos as Record<string, unknown>).sala_reuniao === true;
}

export type PapelNaSala = "anfitriao" | "membro" | "convidado";

/** Permissões do token do LiveKit por papel. Convidado começa sem publicar nem assistir: é a sala de espera. */
export function permissoesDoToken(papel: PapelNaSala) {
  if (papel === "convidado") {
    return { canPublish: false, canSubscribe: false, canPublishData: false, roomAdmin: false };
  }
  return { canPublish: true, canSubscribe: true, canPublishData: true, roomAdmin: papel === "anfitriao" };
}

/** Permissões depois que o anfitrião admite o convidado. */
export const PERMISSOES_ADMITIDO = { canPublish: true, canSubscribe: true, canPublishData: true } as const;

// ------------------------------------------------------------ etapas 3 e 4
/** Deepgram ao vivo: pt-BR, pontuação, parciais, fala separada por pessoa. */
export const DEEPGRAM_URL = "wss://api.deepgram.com/v1/listen?model=nova-2&language=pt-BR&punctuate=true&smart_format=true&interim_results=true&endpointing=300&diarize=true";
/** Subprotocolo do WebSocket da transcrição: o token de sessão viaja aqui, não na URL. */
export const PROTOCOLO_TRANSCRICAO = "crm-token";
/** A ata lê no máximo isto da transcrição (recorte do LiveCoach: 40 mil caracteres). */
export const MAXIMO_DA_TRANSCRICAO = 40_000;
/** Gravação de áudio acima disto não é copiada para o bucket (memória da function e teto do bucket). */
export const MAXIMO_DA_GRAVACAO_BYTES = 40 * 1024 * 1024;
export const MAXIMO_DE_TAREFAS = 10;
export const TAMANHO_MAX_TRECHO = 2000;

/** Metadata da sala no LiveKit: todo mundo vê o aviso de gravação e de transcrição. */
export interface MetadataDaSala { gravando: boolean; transcrevendo: boolean }

export function lerMetadataDaSala(metadata: string | null | undefined): MetadataDaSala {
  const vazio = { gravando: false, transcrevendo: false };
  if (!metadata) return vazio;
  try {
    const m = JSON.parse(metadata) as Partial<MetadataDaSala>;
    return { gravando: m.gravando === true, transcrevendo: m.transcrevendo === true };
  } catch {
    return vazio;
  }
}

export function metadataDaSala(atual: string | null | undefined, mudanca: Partial<MetadataDaSala>): string {
  return JSON.stringify({ ...lerMetadataDaSala(atual), ...mudanca });
}

/** Caminho da gravação no bucket privado: prefixo da organização e um arquivo por egress (parar e gravar de novo não sobrescreve). */
export function caminhoDaGravacao(orgId: string, roomId: string, egressId: string): string {
  const egress = egressId.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64) || "egress";
  return `${orgId}/${roomId}-${egress}.ogg`;
}

/** Trecho que o Deepgram devolveu: só o que a sala precisa. */
export interface TrechoDeepgram { texto: string; final: boolean; falante: number | null }

/**
 * Lê uma mensagem do Deepgram. Trecho vazio ou mensagem de outro tipo
 * (Metadata, UtteranceEnd) devolve null. O falante é o mais frequente entre
 * as palavras do trecho quando a diarização veio.
 */
export function lerMensagemDeepgram(bruto: unknown): TrechoDeepgram | null {
  if (typeof bruto !== "string") return null;
  let msg: { type?: string; is_final?: boolean; channel?: { alternatives?: { transcript?: string; words?: { speaker?: number }[] }[] } };
  try {
    msg = JSON.parse(bruto);
  } catch {
    return null;
  }
  if (msg.type !== "Results") return null;
  const alt = msg.channel?.alternatives?.[0];
  const texto = (alt?.transcript ?? "").replace(/\s+/g, " ").trim().slice(0, TAMANHO_MAX_TRECHO);
  if (!texto) return null;
  const contagem = new Map<number, number>();
  for (const w of alt?.words ?? []) {
    if (typeof w.speaker === "number") contagem.set(w.speaker, (contagem.get(w.speaker) ?? 0) + 1);
  }
  let falante: number | null = null;
  let maior = 0;
  for (const [k, v] of contagem) if (v > maior) { maior = v; falante = k; }
  return { texto, final: msg.is_final === true, falante };
}

/** Nome mostrado na transcrição: a diarização dá só números, sem dizer quem é quem; o rótulo é neutro. */
export function rotuloDoFalante(falante: number | null): string {
  if (falante === null) return "Alguém";
  return `Falante ${falante + 1}`;
}

export interface TrechoDaTranscricao { participant_name: string; text: string }

/** A transcrição em texto corrido para a IA, recortada pelo fim (o que importa está no final da reunião). */
export function transcricaoEmTexto(trechos: TrechoDaTranscricao[], maximo = MAXIMO_DA_TRANSCRICAO): string {
  const linhas = trechos.map((t) => `${t.participant_name}: ${t.text}`).join("\n");
  return linhas.length > maximo ? `[...]\n${linhas.slice(-maximo)}` : linhas;
}

export interface ItemDeAcao { responsavel: string; tarefa: string; prazo: string | null }

export interface Ata {
  resumo: string;
  decisoes: string[];
  objecoes: string[];
  proximos_passos: string[];
  itens: ItemDeAcao[];
}

const limpa = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const lista = (v: unknown, max = 8, tam = 200) => (Array.isArray(v) ? v.map((x) => limpa(x, tam)).filter(Boolean).slice(0, max) : []);

/** Prazo aceito só como data ISO (AAAA-MM-DD) válida e não passada há mais de um dia. */
export function prazoValido(valor: unknown, hoje = new Date()): string | null {
  const s = limpa(valor, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T12:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) return null;
  const ontem = new Date(hoje.getTime() - 24 * 60 * 60 * 1000);
  return d < ontem ? null : s;
}

/** A ata que a IA devolveu, saneada: nada passa sem limite de tamanho e de quantidade. */
export function lerAta(parsed: Record<string, unknown> | null, hoje = new Date()): Ata {
  const itensBrutos = Array.isArray(parsed?.itens) ? parsed!.itens : [];
  const itens: ItemDeAcao[] = [];
  for (const i of itensBrutos.slice(0, MAXIMO_DE_TAREFAS)) {
    if (!i || typeof i !== "object") continue;
    const o = i as Record<string, unknown>;
    const tarefa = limpa(o.tarefa, 200);
    if (!tarefa) continue;
    itens.push({ responsavel: limpa(o.responsavel, 80) || "A definir", tarefa, prazo: prazoValido(o.prazo, hoje) });
  }
  return {
    resumo: limpa(parsed?.resumo, 1200),
    decisoes: lista(parsed?.decisoes),
    objecoes: lista(parsed?.objecoes),
    proximos_passos: lista(parsed?.proximos_passos),
    itens,
  };
}

export function ataVazia(a: Ata): boolean {
  return !a.resumo && a.decisoes.length === 0 && a.proximos_passos.length === 0 && a.itens.length === 0;
}

/** A ata como texto para a atividade do negócio (a linha do tempo mostra texto, não Markdown). */
export function ataEmTexto(a: Ata, linkDaSala: string | null): string {
  const partes: string[] = [];
  if (a.resumo) partes.push(a.resumo);
  if (a.decisoes.length) partes.push(`Decisões:\n${a.decisoes.map((d) => `- ${d}`).join("\n")}`);
  if (a.objecoes.length) partes.push(`Objeções:\n${a.objecoes.map((d) => `- ${d}`).join("\n")}`);
  if (a.proximos_passos.length) partes.push(`Próximos passos:\n${a.proximos_passos.map((d) => `- ${d}`).join("\n")}`);
  if (a.itens.length) partes.push(`Tarefas criadas:\n${a.itens.map((i) => `- ${i.responsavel}: ${i.tarefa}${i.prazo ? ` (até ${i.prazo})` : ""}`).join("\n")}`);
  if (linkDaSala) partes.push(`Transcrição e gravação: ${linkDaSala}`);
  return partes.join("\n\n");
}

/** Título da tarefa criada a partir do item de ação. */
export function tituloDaTarefa(item: ItemDeAcao): string {
  const dono = item.responsavel && item.responsavel.toLowerCase() !== "a definir" ? `${item.responsavel}: ` : "";
  return `${dono}${item.tarefa}`.slice(0, 200);
}

// ----------------------------------------------- endurecimento (revisão #37)
/** Batimento da transcrição: sem ele por mais de um minuto, ela conta como desligada. */
export const TRANSCRICAO_VIVA_MS = 60_000;
export const BATIMENTO_MS = 20_000;
/** Limites do WebSocket da transcrição. */
export const MAXIMO_DO_FRAME_BYTES = 256 * 1024;
export const MAXIMO_PENDENTES_BYTES = 2 * 1024 * 1024;
export const TEMPO_DE_CONEXAO_MS = 8_000;
export const DURACAO_MAXIMA_DA_TRANSCRICAO_MS = 3 * 60 * 60 * 1000;
/** Corpo do webhook do LiveKit, em bytes. */
export const MAXIMO_DO_WEBHOOK_BYTES = 64 * 1024;
/** Briefing: uma geração por minuto por sala. */
export const INTERVALO_DO_BRIEFING_MS = 60_000;
/** Reserva da ata: passado isto sem ata gravada, outra execução pode retomar. */
export const LEASE_DA_ATA_MS = 5 * 60 * 1000;

const HOST_PRIVADO = /^(localhost|.*\.local|.*\.internal|0\.0\.0\.0|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d+\.\d+|\[.*\]|\d+\.\d+\.\d+\.\d+)$/i;
const SUFIXOS_DO_LIVEKIT = [".livekit.cloud", ".livekit.io"];

/**
 * O arquivo da gravação só é baixado de https em host do LiveKit: o host do
 * próprio livekit_url da organização ou um domínio *.livekit.cloud/.io. Rede
 * interna, IP literal e credencial na URL ficam de fora.
 */
export function hostDeGravacaoPermitido(url: string, livekitUrl: string): boolean {
  let u: URL;
  let lk: URL;
  try {
    u = new URL(url);
    lk = new URL(livekitUrl);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" || u.username || u.password) return false;
  const host = u.hostname.toLowerCase();
  if (HOST_PRIVADO.test(host)) return false;
  return host === lk.hostname.toLowerCase() || SUFIXOS_DO_LIVEKIT.some((s) => host.endsWith(s));
}

/** Nome da sala vindo do corpo do webhook ainda não verificado: serve só para achar as chaves que vão verificar. */
export function nomeDaSalaNoCorpo(texto: string): string | null {
  try {
    const bruto = JSON.parse(texto) as { room?: { name?: unknown }; egressInfo?: { roomName?: unknown } };
    const nome = bruto.room?.name ?? bruto.egressInfo?.roomName;
    return typeof nome === "string" && /^crm-[0-9a-f-]{36}$/.test(nome) ? nome : null;
  } catch {
    return null;
  }
}

/** A transcrição está mesmo ligada? Só com a marca e com batimento recente. */
export function transcricaoAtiva(transcribing: boolean, transcribingAt: string | null | undefined, agora = new Date()): boolean {
  if (!transcribing || !transcribingAt) return false;
  const marca = new Date(transcribingAt).getTime();
  return Number.isFinite(marca) && agora.getTime() - marca < TRANSCRICAO_VIVA_MS;
}

/** A reserva da ata pode ser tomada: nunca reservada, ou reservada há mais tempo que o lease sem ata gravada. */
export function reservaDaAtaLivre(wrapupAt: string | null | undefined, temAta: boolean, agora = new Date()): boolean {
  if (temAta) return false;
  if (!wrapupAt) return true;
  const marca = new Date(wrapupAt).getTime();
  return !Number.isFinite(marca) || agora.getTime() - marca > LEASE_DA_ATA_MS;
}
