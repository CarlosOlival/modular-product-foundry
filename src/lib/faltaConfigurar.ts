import type { ModuloKey } from "@/lib/modulos";
import { SKIPPED_PREFIX } from "@/hooks/useSetup";

export interface ItemDoChecklist {
  ok: boolean;
  detalhe?: string;
}

export interface PendenciaDeConfiguracao {
  chave: string;
  rotulo: string;
  detalhe: string;
  /** Tela onde se resolve. */
  to: string;
}

export interface EntradaDasPendencias {
  empresaOk: boolean;
  checklist: { canal: ItemDoChecklist; ia: ItemDoChecklist; pipeline: ItemDoChecklist; voz: ItemDoChecklist };
  /** `completed_steps` do setup_progress (inclui os `pulado:` ). */
  passos: string[];
  ligado: (modulo: ModuloKey) => boolean;
  /** Alguma conta de canal caiu (estado "desconectada"). */
  precisaReconectar: boolean;
  /** Já há outro membro aprovado ou um convite aberto. */
  equipeFeita: boolean;
  /** Gmail conectado ou chave do Resend salva. */
  emailFeito: boolean;
}

const pulado = (passos: string[], etapa: string) => passos.includes(`${SKIPPED_PREFIX}${etapa}`);

/**
 * O que ainda falta configurar, na ordem do assistente. É a lista do card
 * "Falta configurar" do Dashboard (P3-5): estado real de cada item, não a
 * etapa por onde a pessoa passou (uma etapa pulada deixa de cobrar quando o
 * que ela pedia foi feito por outra tela). Vazio = tudo pronto, o card some.
 */
export function pendenciasDeConfiguracao(e: EntradaDasPendencias): PendenciaDeConfiguracao[] {
  const itens: PendenciaDeConfiguracao[] = [];
  if (!e.empresaOk) {
    itens.push({ chave: "empresa", rotulo: "Empresa", detalhe: "Nome e setor da empresa ainda não preenchidos.", to: "/settings" });
  }
  if (e.ligado("atendimento_whatsapp") && (e.precisaReconectar || !e.checklist.canal.ok)) {
    itens.push({
      chave: "canal",
      rotulo: "Canal de atendimento",
      detalhe: e.precisaReconectar
        ? "Precisa reconectar: uma conta caiu e a IA não recebe mensagens por ela."
        : e.checklist.canal.detalhe ?? "Nenhum canal conectado: a IA não recebe nem responde mensagens.",
      to: "/settings/integrations?integration=channels",
    });
  }
  // A etapa de IA só existe com o WhatsApp ligado (etapasDoAssistente): mesma regra aqui.
  if (e.ligado("atendimento_whatsapp") && e.ligado("ia_atendimento") && !e.checklist.ia.ok) {
    itens.push({ chave: "ia", rotulo: "IA de atendimento", detalhe: e.checklist.ia.detalhe ?? "Perfil da IA ainda não criado.", to: "/settings/ia" });
  }
  if (e.ligado("voz") && !e.checklist.voz.ok) {
    itens.push({ chave: "voz", rotulo: "Voz da agente", detalhe: e.checklist.voz.detalhe ?? "Chave da ElevenLabs e voz ainda não configuradas.", to: "/settings/ia" });
  }
  if (!e.checklist.pipeline.ok) {
    itens.push({ chave: "pipeline", rotulo: "Funil de vendas", detalhe: e.checklist.pipeline.detalhe ?? "Etapas do funil ainda não revisadas.", to: "/settings/automations?secao=funil" });
  }
  if (pulado(e.passos, "equipe") && !e.equipeFeita) {
    itens.push({ chave: "equipe", rotulo: "Equipe", detalhe: "Etapa pulada: ninguém mais foi convidado ainda.", to: "/settings/team" });
  }
  if (e.ligado("email") && pulado(e.passos, "email") && !e.emailFeito) {
    itens.push({ chave: "email", rotulo: "E-mail", detalhe: "Etapa pulada: Gmail e Resend ficam em Integrações.", to: "/settings/integrations?integration=resend" });
  }
  if (pulado(e.passos, "kit")) {
    itens.push({ chave: "kit", rotulo: "Kit inicial", detalhe: "Etapa pulada: automações e modelos sugeridos não foram montados.", to: "/settings/automations" });
  }
  return itens;
}
