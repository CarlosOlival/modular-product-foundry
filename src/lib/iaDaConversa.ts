/**
 * A IA responde nesta conversa?
 *
 * Toda conversa nasce com o status `ai_active`, ligada a IA ou não. O status só
 * diz que ninguém assumiu: quem decide se a IA responde é a configuração da
 * empresa (Configurações > IA) e a do número por onde a conversa entrou
 * (Integrações > Canais). Segue o que a function ai-reply confere antes de
 * responder, com duas diferenças conhecidas:
 *  - horário de atendimento: fora dele a IA não responde e o selo continua
 *    "IA ativa" (a IA está ligada; quem lê o selo não está vendo o relógio);
 *  - conversa antiga sem número gravado: a function procura um número do mesmo
 *    provedor, e aqui vale só a IA da empresa.
 */
interface ConversaDaIA {
  status: string;
  channel_account_id?: string | null;
  /** Conversa do Modo Demonstração: a function ignora a regra do número. */
  is_demo?: boolean | null;
}

interface ContaDaIA {
  id: string;
  ai_enabled: boolean;
  is_active: boolean;
}

export interface SituacaoDaIA {
  iaDaEmpresaLigada: boolean;
  contas: readonly ContaDaIA[];
}

export function iaRespondeNaConversa(conversa: ConversaDaIA, situacao: SituacaoDaIA): boolean {
  if (conversa.status !== "ai_active" || !situacao.iaDaEmpresaLigada) return false;
  if (conversa.is_demo) return true;
  const conta = situacao.contas.find((c) => c.id === conversa.channel_account_id);
  // Conversa sem número gravado (anterior aos canais múltiplos) segue a IA da empresa.
  if (!conta) return true;
  return conta.is_active && conta.ai_enabled;
}
