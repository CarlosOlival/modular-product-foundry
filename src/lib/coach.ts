/**
 * Coach de reunião no navegador (recurso 6): tipos do estado que a function
 * meeting-coach grava em meeting_rooms.coach e as regras de tela (rótulos,
 * checklist em texto para o cadastro do playbook). A análise mora no servidor.
 */

export type StatusDoItem = "sim" | "nao" | "parcial" | "pendente";
export type TipoDaDica = "dica" | "alerta" | "sugestao_fala" | "ponto_positivo";
export type PrioridadeDaDica = "alta" | "media" | "baixa";

export interface ItemDoChecklist { id: string; label: string; description?: string }
export interface ItemAvaliado { id: string; label: string; status: StatusDoItem; comentario: string }
export interface Dica { id: string; tipo: TipoDaDica; texto: string; prioridade: PrioridadeDaDica; resolvida: boolean }

export interface EstadoDoCoach {
  progresso: number;
  checklist: ItemAvaliado[];
  dicas: Dica[];
  analisado_em: string;
  playbook_id: string | null;
  trechos_lidos: number;
  analisando_em?: string | null;
}

/** Valor enviado à function para usar o playbook embutido de reunião de vendas. */
export const PLAYBOOK_EMBUTIDO = "padrao";
/** Depois de um erro ou de "nada novo", o relógio espera mais antes de tentar de novo. */
export const ESPERA_APOS_FALHA_MS = 2 * 60_000;

export interface Playbook {
  id: string;
  name: string;
  meeting_type: string;
  playbook_content: string;
  checklist: ItemDoChecklist[];
  is_default: boolean;
}

/** Mesmo intervalo mínimo da function: o botão "Analisar agora" respeita. */
export const INTERVALO_DO_COACH_MS = 60_000;
export const MAXIMO_DE_ITENS = 20;

export const ROTULO_DA_DICA: Record<TipoDaDica, string> = {
  dica: "Dica",
  alerta: "Alerta",
  sugestao_fala: "Sugestão de fala",
  ponto_positivo: "Ponto positivo",
};

export const ROTULO_DO_STATUS: Record<StatusDoItem, string> = {
  sim: "Feito",
  nao: "Faltou",
  parcial: "Em parte",
  pendente: "Ainda não",
};

export function lerEstadoDoCoach(bruto: unknown): EstadoDoCoach | null {
  if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return null;
  const o = bruto as Partial<EstadoDoCoach>;
  if (typeof o.analisado_em !== "string") return null;
  // A reserva de uma análise recém-começada ainda não tem resultado: a tela mostra o anterior (vazio).
  if (new Date(o.analisado_em).getTime() === 0 && !Array.isArray(o.checklist)) return null;
  return {
    progresso: typeof o.progresso === "number" ? Math.max(0, Math.min(100, o.progresso)) : 0,
    checklist: Array.isArray(o.checklist) ? (o.checklist as ItemAvaliado[]) : [],
    dicas: Array.isArray(o.dicas) ? (o.dicas as Dica[]) : [],
    analisado_em: o.analisado_em,
    playbook_id: typeof o.playbook_id === "string" ? o.playbook_id : null,
    trechos_lidos: typeof o.trechos_lidos === "number" ? o.trechos_lidos : 0,
  };
}

export function lerChecklist(bruto: unknown): ItemDoChecklist[] {
  if (!Array.isArray(bruto)) return [];
  return bruto.slice(0, MAXIMO_DE_ITENS).filter((b): b is ItemDoChecklist => !!b && typeof b === "object" && typeof (b as ItemDoChecklist).label === "string")
    .map((b) => ({ id: String(b.id ?? ""), label: b.label, ...(b.description ? { description: String(b.description) } : {}) }));
}

/** Linhas "Rótulo: descrição" do formulário viram itens; o id é derivado do rótulo (a function refaz a mesma conta). */
export function checklistDoTexto(linhas: string): ItemDoChecklist[] {
  const itens: ItemDoChecklist[] = [];
  for (const l of linhas.split(/\r?\n/).map((x) => x.trim()).filter(Boolean)) {
    if (itens.length >= MAXIMO_DE_ITENS) break;
    const [label, ...resto] = l.split(":");
    const rotulo = label.trim().slice(0, 120);
    if (!rotulo) continue;
    const description = resto.join(":").trim().slice(0, 240);
    itens.push({ id: idDoItem(rotulo), label: rotulo, ...(description ? { description } : {}) });
  }
  return itens;
}

export function idDoItem(label: string): string {
  const slug = label.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
  return slug || "item";
}

export function textoDoChecklist(itens: ItemDoChecklist[]): string {
  return itens.map((i) => (i.description ? `${i.label}: ${i.description}` : i.label)).join("\n");
}

/**
 * Quanto falta para a próxima análise automática, em segundos (0 quando já
 * pode). Conta a partir da última TENTATIVA deste navegador (com sucesso ou
 * não), não só da última análise gravada: um "nada novo" ou um erro não vira
 * uma chamada por segundo.
 */
export function segundosParaProxima(ultimaTentativa: number | null | undefined, intervalo = INTERVALO_DO_COACH_MS, agora = Date.now()): number {
  if (!ultimaTentativa) return 0;
  return Math.max(0, Math.ceil((ultimaTentativa + intervalo - agora) / 1000));
}
