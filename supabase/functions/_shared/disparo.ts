// Conexão Flow CRM → Disparo WhatsApp (API oficial): o grupo de contatos do CRM
// vira a lista de uma campanha no Disparo. Só o lado do CRM: aqui se resolve
// o grupo (os critérios do dinâmico são os mesmos da tela, src/hooks/useContactGroups.ts)
// e se monta o corpo que o endpoint do Disparo recebe. As chaves ficam no
// Vault da organização (serviços `disparo_url` e `disparo_api_key`).

export const SERVICO_DISPARO_URL = "disparo_url";
export const SERVICO_DISPARO_CHAVE = "disparo_api_key";
/** Teto por envio: acima disto a pessoa divide o grupo. */
export const MAXIMO_DE_CONTATOS = 5000;
/** Página de leitura no banco (o PostgREST corta em 1000 por padrão). */
export const PAGINA = 1000;
export const TEMPO_LIMITE_MS = 20_000;
/** O que se lê do corpo de uma resposta de erro do Disparo para o log. */
export const MAXIMO_DO_CORPO_DE_ERRO = 4096;

export interface CriteriosDoGrupo {
  status?: string[];
  tagIds?: string[];
  minScore?: number;
  inactiveDays?: number;
}

export interface ContatoDoCrm {
  id?: string;
  first_name: string;
  last_name: string | null;
  whatsapp_phone: string | null;
  phone: string | null;
  tags: string[];
  /** Para os critérios do grupo dinâmico. */
  status?: string | null;
  lead_score?: number | null;
  updated_at?: string | null;
  tagIds?: string[];
}

export interface ContatoParaDisparo {
  name: string;
  phone: string;
  tags: string[];
}

export interface ListaParaDisparo {
  list_name: string;
  contacts: ContatoParaDisparo[];
}

const DIA_MS = 24 * 60 * 60 * 1000;

/** Mesma regra de src/hooks/useContactGroups.ts (matchesCriteria): todas as condições preenchidas valem. */
export function contatoAtendeCriterios(c: ContatoDoCrm, criterios: CriteriosDoGrupo | null | undefined, agora = Date.now()): boolean {
  if (!criterios) return true;
  if (criterios.status?.length && !criterios.status.includes(c.status ?? "")) return false;
  if (criterios.tagIds?.length) {
    const minhas = new Set(c.tagIds ?? []);
    if (!criterios.tagIds.every((t) => minhas.has(t))) return false;
  }
  if (criterios.minScore !== undefined && criterios.minScore !== null && (c.lead_score ?? 0) < criterios.minScore) return false;
  if (criterios.inactiveDays !== undefined && criterios.inactiveDays !== null) {
    const ref = c.updated_at ? Date.parse(c.updated_at) : NaN;
    if (!Number.isFinite(ref) || agora - ref < criterios.inactiveDays * DIA_MS) return false;
  }
  return true;
}

/**
 * Só dígitos. Com 10 ou 11 dígitos é tratado como número brasileiro e ganha
 * o 55; número de fora precisa vir com o DDI. Menos de 10 dígitos não é telefone.
 */
export function telefoneParaDisparo(whatsapp: string | null | undefined, fixo: string | null | undefined): string | null {
  for (const v of [whatsapp, fixo]) {
    const d = (v ?? "").replace(/\D/g, "");
    if (d.length < 10) continue;
    return d.length === 10 || d.length === 11 ? `55${d}` : d;
  }
  return null;
}

/**
 * Lista no formato do Disparo. Contato sem telefone fica de fora (vai no resumo
 * como `sem_telefone`); dois contatos com o mesmo número entram uma vez.
 */
export function montarListaParaDisparo(nomeDaLista: string, contatos: ContatoDoCrm[]): { lista: ListaParaDisparo; semTelefone: number; repetidos: number } {
  const vistos = new Set<string>();
  const contacts: ContatoParaDisparo[] = [];
  let semTelefone = 0;
  let repetidos = 0;
  for (const c of contatos) {
    const phone = telefoneParaDisparo(c.whatsapp_phone, c.phone);
    if (!phone) { semTelefone += 1; continue; }
    if (vistos.has(phone)) { repetidos += 1; continue; }
    vistos.add(phone);
    contacts.push({ name: [c.first_name, c.last_name].filter(Boolean).join(" ").trim() || phone, phone, tags: c.tags });
  }
  return { lista: { list_name: nomeDaLista.trim().slice(0, 120) || "Grupo do Flow CRM", contacts }, semTelefone, repetidos };
}

/** Chave de idempotência pelo conteúdo: a mesma lista é o mesmo envio; lista diferente é envio novo. */
export async function chaveDaLista(groupId: string, lista: ListaParaDisparo): Promise<string> {
  const base = `${lista.list_name}\n${[...lista.contacts.map((c) => c.phone)].sort().join(",")}`;
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(base));
  const hex = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${groupId}:${hex.slice(0, 32)}`;
}
