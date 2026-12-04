/**
 * Regras puras da sala de reunião do CRM no navegador (recurso 5). O que decide
 * quem entra fica no servidor (supabase/functions/_shared/sala.ts); aqui é só
 * o que a tela precisa: links, rótulos e a leitura da sala de espera.
 */

export type StatusSala = "scheduled" | "lobby" | "live" | "ended";

export const STATUS_SALA_LABEL: Record<StatusSala, string> = {
  scheduled: "Aguardando",
  lobby: "Alguém esperando",
  live: "Ao vivo",
  ended: "Encerrada",
};

export const PREFIXO_CONVIDADO = "guest-";

/** Serviços do Vault que a sala usa (mesmos nomes da function meeting-token). */
export const SERVICOS_SALA = ["livekit_url", "livekit_api_key", "livekit_api_secret"] as const;
/** Transcrição (etapa 3): opcional para a sala funcionar. */
export const SERVICO_TRANSCRICAO = "deepgram_api_key";
/** Subprotocolo do WebSocket da transcrição (mesmo nome da function meeting-transcribe). */
export const PROTOCOLO_TRANSCRICAO = "crm-token";

/** O que o LiveKit guarda na metadata da sala: aviso de gravação e de transcrição para todos. */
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

/** Texto do aviso que todo mundo vê na sala (LGPD): o que está sendo registrado. */
export function avisoDeRegistro(m: MetadataDaSala): string | null {
  if (m.gravando && m.transcrevendo) return "Esta reunião está sendo gravada e transcrita.";
  if (m.gravando) return "Esta reunião está sendo gravada.";
  if (m.transcrevendo) return "Esta reunião está sendo transcrita.";
  return null;
}

export interface ItemDeAcao { responsavel: string; tarefa: string; prazo: string | null }

/** A ata gerada pela IA, como a function meeting-wrapup grava em meeting_rooms.ata. */
export interface Ata {
  resumo: string;
  decisoes: string[];
  objecoes: string[];
  proximos_passos: string[];
  itens: ItemDeAcao[];
}

export function lerAta(bruto: unknown): Ata | null {
  if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return null;
  const o = bruto as Partial<Ata>;
  const lista = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  const itens = Array.isArray(o.itens)
    ? o.itens.filter((i): i is ItemDeAcao => !!i && typeof i === "object" && typeof (i as ItemDeAcao).tarefa === "string")
      .map((i) => ({ responsavel: String(i.responsavel ?? "A definir"), tarefa: i.tarefa, prazo: typeof i.prazo === "string" ? i.prazo : null }))
    : [];
  return { resumo: typeof o.resumo === "string" ? o.resumo : "", decisoes: lista(o.decisoes), objecoes: lista(o.objecoes), proximos_passos: lista(o.proximos_passos), itens };
}

/** Página do anfitrião e da equipe. */
export function linkDaSala(roomId: string): string {
  return `/reuniao/${roomId}`;
}

/** Link público do convidado: o token viaja só na URL e nunca é guardado em claro. */
export function linkDoConvidado(origem: string, token: string): string {
  return `${origem.replace(/\/$/, "")}/r/${token}`;
}

export function rotuloDoStatus(status: string): string {
  return STATUS_SALA_LABEL[status as StatusSala] ?? status;
}

export function ehConvidado(identity: string | undefined): boolean {
  return !!identity && identity.startsWith(PREFIXO_CONVIDADO);
}

/** Metadata que a function grava no token: `{ aguardando: true }` enquanto o anfitrião não admite. */
export function aguardandoNaMetadata(metadata: string | null | undefined): boolean {
  if (!metadata) return false;
  try {
    const lido = JSON.parse(metadata) as { aguardando?: unknown };
    return lido?.aguardando === true;
  } catch {
    return false;
  }
}

/** Colunas da grade de vídeo pelo número de pessoas (até 4 na sala pequena, mas a grade aguenta mais). */
export function colunasDaGrade(participantes: number): string {
  if (participantes <= 1) return "grid-cols-1";
  if (participantes <= 4) return "grid-cols-2";
  if (participantes <= 9) return "grid-cols-3";
  return "grid-cols-4";
}

/** Primeira letra para o avatar de quem está sem câmera. */
export function inicialDoNome(nome: string | undefined, identity: string | undefined): string {
  const base = (nome || identity || "?").trim();
  return base.charAt(0).toUpperCase() || "?";
}

/** Texto do convite para copiar junto com o link. */
export function textoDoConvite(titulo: string, link: string, quando: string | null): string {
  const data = quando ? ` em ${quando}` : "";
  return `Olá! Nossa reunião "${titulo}"${data} será por vídeo. Entre por este link, sem instalar nada: ${link}`;
}

export function formatarQuando(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}
