// Grava na conversa a mensagem que a empresa enviou por fora do CRM, sem
// duplicar o que o próprio CRM enviou. É a parte comum aos três provedores
// (Evolution, Zernio e Meta); cada webhook lê o formato dele e chama aqui.
// As regras estão em mensagemDoCelular.ts.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { foiEnvioSemConversa, VALOR_REPETIDO } from "./envioDoCrm.ts";
import {
  type ConteudoEnviado, destinoDoEco, type EnviadaRecente, ESPERA_ANTES_DE_GRAVAR_MS, JANELA_DO_ECO_SEGUNDOS,
} from "./mensagemDoCelular.ts";

export interface EnviadaPorFora {
  orgId: string;
  conversaId: string;
  /** Ids da mensagem no provedor. O primeiro é o que fica gravado. */
  ids: readonly string[];
  conteudo: ConteudoEnviado;
  /** "celular" mostra o rótulo "Enviada pelo celular" na conversa. */
  origem: "celular" | null;
  /** Hora do envio informada pelo provedor; sem ela vale a hora da chegada. */
  enviadaEm?: string | null;
  /** Baixa e guarda a mídia; só é chamada se a mensagem for mesmo entrar. */
  guardarMidia: () => Promise<string | null>;
}

const esperar = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Devolve o que foi feito, em texto, para o log do webhook. Lança se o banco falhar. */
export async function gravarEnviadaPorFora(
  admin: SupabaseClient, enviada: EnviadaPorFora, esperaMs = ESPERA_ANTES_DE_GRAVAR_MS,
): Promise<string> {
  const [idNoProvedor, ...outrosIds] = enviada.ids;
  if (!idNoProvedor) return "enviada sem id do provedor";

  await esperar(esperaMs);

  // Lembrete de reunião e aviso ao time saem pelo CRM sem virar mensagem de conversa.
  const semConversa = await Promise.all(enviada.ids.map((id) => foiEnvioSemConversa(admin, id)));
  if (semConversa.some(Boolean)) return "eco de envio automático do CRM";

  const desde = new Date(Date.now() - JANELA_DO_ECO_SEGUNDOS * 1000).toISOString();
  const [comEsseId, semId] = await Promise.all([
    admin.from("conversation_messages").select("id, content, type, provider_message_id")
      .in("provider_message_id", [...enviada.ids]).limit(1),
    admin.from("conversation_messages").select("id, content, type, provider_message_id")
      .eq("conversation_id", enviada.conversaId).eq("direction", "outbound")
      // Envio que falhou não saiu: não pode passar por eco de uma mensagem real.
      .is("provider_message_id", null).not("is_internal_note", "is", true).neq("status", "failed")
      .gte("sent_at", desde).order("sent_at", { ascending: true }),
  ]);
  if (comEsseId.error || semId.error) {
    throw new Error(`mensagens recentes não lidas: ${(comEsseId.error ?? semId.error)!.message}`);
  }
  const recentes = [...(comEsseId.data ?? []), ...(semId.data ?? [])] as EnviadaRecente[];

  const { conteudo } = enviada;
  const destino = destinoDoEco({ idNoProvedor, outrosIds, texto: conteudo.texto, tipo: conteudo.tipo }, recentes);
  if (destino.acao === "ignorar") return "eco de mensagem enviada pelo CRM";

  if (destino.acao === "completar") {
    const { error } = await admin.from("conversation_messages")
      .update({ provider_message_id: idNoProvedor }).eq("id", destino.mensagemId).is("provider_message_id", null);
    if (error && error.code !== VALOR_REPETIDO) throw new Error(`id do envio não completado: ${error.message}`);
    return "eco de mensagem enviada pelo CRM (id completado)";
  }

  const { error } = await admin.from("conversation_messages").insert({
    conversation_id: enviada.conversaId,
    org_id: enviada.orgId,
    direction: "outbound",
    content: conteudo.texto || null,
    media_url: conteudo.tipo === "text" ? null : await enviada.guardarMidia(),
    provider_message_id: idNoProvedor,
    type: conteudo.tipo,
    status: "sent",
    origem: enviada.origem,
    ...(enviada.enviadaEm ? { sent_at: enviada.enviadaEm } : {}),
  });
  // Reentrega do mesmo aviso, ou o CRM gravou neste meio tempo: já está na conversa.
  if (error?.code === VALOR_REPETIDO) return "eco de mensagem já gravada";
  if (error) throw new Error(`mensagem enviada por fora não gravada: ${error.message}`);

  // A prévia da lista só muda se esta for a mensagem mais nova da conversa: o
  // aviso pode chegar depois de o cliente já ter respondido.
  const quando = enviada.enviadaEm ?? new Date().toISOString();
  const { error: erroDaPrevia } = await admin.from("conversations")
    .update({ last_message_at: quando, last_message_preview: conteudo.previa, updated_at: new Date().toISOString() })
    .eq("id", enviada.conversaId).or(`last_message_at.is.null,last_message_at.lte."${quando}"`);
  if (erroDaPrevia) console.error(`[enviadaPorFora] prévia da conversa não atualizada: ${erroDaPrevia.message}`);
  return enviada.origem === "celular" ? "mensagem do celular gravada" : "mensagem enviada por fora gravada";
}
