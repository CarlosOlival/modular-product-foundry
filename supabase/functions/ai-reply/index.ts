// Gera e envia a resposta da IA para uma conversa de WhatsApp.
//
// Chamada pelos webhooks (evolution-webhook / meta-webhook) após uma mensagem
// inbound, quando a conversa está com a IA ativa. Monta o contexto (personalidade,
// base de conhecimento, produtos, janela de mensagens), chama o LLM, grava a
// resposta e entrega pelo provedor.
//
// O provedor de IA é escolhido em _shared/ai.ts: Anthropic quando o secret
// ANTHROPIC_API_KEY existir, senão o AI Gateway do Lovable. O system prompt pede
// resposta direta, sem raciocínio no corpo, em qualquer um dos dois.
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import {
  carregarFunil,
  etapasQueAIAPodeUsar,
  garantirNegocioAberto,
  moverNegocio,
  registrarNotaIA,
  type EtapaDoFunil,
} from "../_shared/negocio.ts";
import { chamarIA, ErroIA, type FerramentaIA, type MensagemIA } from "../_shared/ai.ts";
import {
  bytesParaBase64, gerarAudioDaResposta, resolverChaveElevenLabs, salvarAudioNoBucket,
} from "../_shared/audio.ts";
import { PREFIXO_SIMULADO } from "../_shared/demo.ts";
import { chamadaInterna, naoAutorizado } from "../_shared/seguranca.ts";
import { dentroDoHorario } from "../_shared/horario.ts";
import { instrucaoDaOrigem, perfilDaOrigem } from "../_shared/perfilOrigem.ts";
import { contaDaConversa, instrucaoDaConta, zernioAccountIdDaConta } from "../_shared/canal.ts";
import { FERRAMENTAS_CONHECIMENTO, blocoDeVerdade, buscarConhecimento, carregarFatosCanonicos, registrarDuvida } from "../_shared/conhecimento.ts";
import { FERRAMENTAS_AGENDA, acaoDaAfirmacaoAgenda, agendamentoFoiSalvo, carregarPolitica, confirmacaoAgendaPermitida, executarFerramentaAgenda, fusoDaOrg, instrucaoAgenda } from "../_shared/agenda.ts";
import { blocoDoLead, lerMemoria } from "../_shared/leadState.ts";
import { gravarMensagemDoCrm } from "../_shared/envioDoCrm.ts";


/** Frases em que a IA promete voltar com a informação (vira pendência na base de conhecimento). */
const PROMETE_CONFIRMAR = /(vou|irei|vamos|deixa eu|preciso)\s+(confirmar|verificar|checar|consultar|conferir)[^.!?]{0,40}(equipe|time|pessoal|respons[aá]vel)|(confirmo|verifico|consulto|confiro)\s+com\s+(a\s+)?(equipe|time)|n[aã]o\s+(encontrei|tenho)\s+(essa|esta|a)\s+informa[cç][aã]o/i;
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ZERNIO_API = "https://zernio.com/api/v1";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/** Detecção de intenção de compra (Parte 6 do Sprint 10A), gravada pela tela de IA. */
interface PurchaseIntentRules {
  keywords?: string[];
  notify?: boolean;
  move_to_stage_id?: string | null;
  take_over?: boolean;
}

interface TriggerRules {
  keywords?: string[];
  max_ai_turns?: number;
  purchase_intent?: PurchaseIntentRules;
}

/** Ações da IA no funil (ai_messaging_config.funnel_actions), gravadas pela tela de IA. */
interface FunnelActions {
  enabled?: boolean;
  /** auto = move sozinha; suggest = só registra a sugestão e avisa o responsável. */
  mode?: "auto" | "suggest";
  /** Vazio = qualquer etapa do funil. */
  allowed_stage_ids?: string[];
}

/** Normaliza para comparar nome de etapa dito pelo modelo com o cadastrado. */
function chave(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function matchesKeyword(text: string, keywords: string[] | undefined): boolean {
  const lower = text.toLowerCase();
  for (const kw of keywords ?? []) {
    if (kw && lower.includes(kw.toLowerCase())) return true;
  }
  return false;
}

/** Decide se a mensagem do cliente deve escalar para humano. */
function shouldEscalate(text: string, rules: TriggerRules, aiTurns: number, maxTurns: number): boolean {
  if (matchesKeyword(text, rules.keywords)) return true;
  if (maxTurns > 0 && aiTurns >= maxTurns) return true;
  return false;
}

/**
 * Mesma mecânica de keywords do shouldEscalate, ações diferentes: intenção de
 * compra notifica o responsável e opcionalmente move o deal, em vez de tirar a
 * IA da conversa (a não ser que take_over esteja ligado).
 */
function detectPurchaseIntent(text: string, rules: PurchaseIntentRules | undefined): boolean {
  if (!rules) return false;
  return matchesKeyword(text, rules.keywords);
}


/** Dados da conversa necessários para entregar a resposta em qualquer provedor. */
interface ConversaEntrega {
  org_id: string;
  provider: string;
  phone_number: string;
  channel?: string | null;
  provider_conversation_id?: string | null;
  /** Conta de canal pela qual a conversa entrou; a resposta sai pela mesma. */
  channel_account_id?: string | null;
  /** Conversa de demonstração: nada é entregue a provedor nenhum. */
  is_demo?: boolean | null;
}

interface Entrega {
  providerMessageId: string | null;
  /** true quando o provedor aceitou o áudio; false = seguiu (ou caiu para) texto. */
  comoAudio: boolean;
}

/**
 * Entrega a resposta ao cliente pelo provedor da conversa.
 *
 * Com `audio`, tenta enviar como nota de voz; qualquer falha no envio de áudio
 * cai para texto no mesmo provedor — o lead nunca fica sem resposta por causa
 * de um recurso opcional.
 */
async function deliver(
  // `ReturnType<typeof createClient>` resolve os genéricos como `never` e não
  // aceita o cliente real (`SupabaseClient<any, "public", any>`), o que fazia
  // `deno check` acusar erro nas duas chamadas. Tipar pela instância evita isso.
  admin: SupabaseClient,
  conversation: ConversaEntrega,
  content: string,
  audio: Uint8Array | null = null,
): Promise<Entrega> {
  const { provider, org_id: orgId, phone_number: phone } = conversation;

  // Trava do modo demonstração. Os números/ids das conversas demo são
  // fictícios: entregar de verdade poderia mandar a resposta da IA para um
  // desconhecido. A mensagem ainda é gravada por quem chamou, então a demo
  // continua parecendo um atendimento real.
  if (conversation.is_demo) {
    console.log(`[demo] resposta da IA simulada na org ${orgId} — nada saiu para o provedor.`);
    return { providerMessageId: `${PREFIXO_SIMULADO}-${crypto.randomUUID()}`, comoAudio: false };
  }

  // A resposta sai pela conta (número) em que a conversa entrou.
  const conta = await contaDaConversa(admin, conversation);
  if (!conta) {
    console.error(`[ai-reply] nenhuma conta ativa do provedor ${provider} na org ${orgId}.`);
    return { providerMessageId: null, comoAudio: false };
  }

  if (provider === "evolution") {
    const instance = conta.evolution;
    if (!instance) return { providerMessageId: null, comoAudio: false };

    if (audio) {
      // A Evolution converte o mp3 em ogg/opus (PTT) quando `encoding` está ligado.
      const resp = await fetch(
        `${instance.server_url}/message/sendWhatsAppAudio/${instance.instance_name}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: instance.api_key as string },
          body: JSON.stringify({ number: phone, audio: bytesParaBase64(audio), encoding: true }),
        },
      );
      if (resp.ok) {
        const result = await resp.json().catch(() => ({}));
        return { providerMessageId: result?.key?.id ?? null, comoAudio: true };
      }
      console.error(`[ai-reply] Evolution recusou o áudio [${resp.status}]: ${(await resp.text()).slice(0, 300)} — enviando em texto.`);
    }

    const resp = await fetch(`${instance.server_url}/message/sendText/${instance.instance_name}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: instance.api_key as string },
      body: JSON.stringify({ number: phone, text: content }),
    });
    if (!resp.ok) return { providerMessageId: null, comoAudio: false };
    const result = await resp.json().catch(() => ({}));
    return { providerMessageId: result?.key?.id ?? null, comoAudio: false };
  }

  // Zernio (multicanal). Sem este ramo, conversas do Zernio caíam no ramo da
  // Meta e falhavam silenciosamente. A API de inbox aceita texto — voz, por ora,
  // é entregue como texto neste provedor.
  if (provider === "zernio") {
    const zernioConversationId = conversation.provider_conversation_id;
    if (!zernioConversationId) {
      console.error("[ai-reply] conversa do Zernio sem provider_conversation_id — não é possível responder.");
      return { providerMessageId: null, comoAudio: false };
    }

    const config = conta.zernio;
    if (!config) return { providerMessageId: null, comoAudio: false };

    // accountId é obrigatório no envio: o da conta de canal ou, para conversa
    // herdada sem conta, a conta conectada da plataforma.
    const accountId = await zernioAccountIdDaConta(conta, (conversation.channel as string) ?? "whatsapp");
    if (!accountId) {
      console.error(`[ai-reply] nenhuma conta conectada no Zernio para o canal ${conversation.channel}.`);
      return { providerMessageId: null, comoAudio: false };
    }

    const sendResp = await fetch(
      `${ZERNIO_API}/inbox/conversations/${zernioConversationId}/messages`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.api_key}` },
        body: JSON.stringify({ accountId, message: content }),
      },
    );
    if (!sendResp.ok) {
      console.error(`[ai-reply] Zernio recusou o envio [${sendResp.status}]: ${(await sendResp.text()).slice(0, 200)}`);
      return { providerMessageId: null, comoAudio: false };
    }
    const result = await sendResp.json().catch(() => ({}));
    return { providerMessageId: result?.data?.messageId ?? null, comoAudio: false };
  }

  // Meta
  const instance = conta.meta;
  if (!instance) return { providerMessageId: null, comoAudio: false };

  if (audio) {
    // A Cloud API não aceita binário inline: sobe a mídia e envia pelo id.
    const form = new FormData();
    form.append("messaging_product", "whatsapp");
    form.append("type", "audio/mpeg");
    form.append("file", new Blob([audio as unknown as BlobPart], { type: "audio/mpeg" }), "resposta.mp3");
    const upResp = await fetch(
      `https://graph.facebook.com/v21.0/${instance.phone_number_id}/media`,
      { method: "POST", headers: { Authorization: `Bearer ${instance.access_token}` }, body: form },
    );
    const upData = upResp.ok ? await upResp.json().catch(() => ({})) : null;
    const mediaId = upData?.id as string | undefined;
    if (!mediaId) {
      console.error(`[ai-reply] upload de áudio na Meta falhou [${upResp.status}] — enviando em texto.`);
    } else {
      const audioResp = await fetch(
        `https://graph.facebook.com/v21.0/${instance.phone_number_id}/messages`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${instance.access_token}`,
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: phone,
            type: "audio",
            audio: { id: mediaId },
          }),
        },
      );
      if (audioResp.ok) {
        const result = await audioResp.json().catch(() => ({}));
        return { providerMessageId: result?.messages?.[0]?.id ?? null, comoAudio: true };
      }
      console.error(`[ai-reply] Meta recusou o áudio [${audioResp.status}]: ${(await audioResp.text()).slice(0, 300)} — enviando em texto.`);
    }
  }

  const resp = await fetch(
    `https://graph.facebook.com/v21.0/${instance.phone_number_id}/messages`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${instance.access_token}`,
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: phone,
        type: "text",
        text: { body: content },
      }),
    },
  );
  if (!resp.ok) return { providerMessageId: null, comoAudio: false };
  const result = await resp.json().catch(() => ({}));
  return { providerMessageId: result?.messages?.[0]?.id ?? null, comoAudio: false };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Só os webhooks do próprio projeto chamam, com a service role. Sem essa
  // trava, qualquer um com o id de uma conversa fazia a IA responder nela.
  if (!chamadaInterna(req)) return naoAutorizado();

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { conversation_id } = await req.json().catch(() => ({}));
    if (!conversation_id) return json({ error: "Informe conversation_id." }, 400);

    const { data: conversation } = await admin
      .from("conversations")
      .select("id, org_id, phone_number, provider, status, assigned_to, contact_id, deal_id, channel_contact_name, channel, provider_conversation_id, channel_account_id, is_demo")
      .eq("id", conversation_id)
      .maybeSingle();
    if (!conversation) return json({ error: "Conversa não encontrada" }, 404);

    // A IA só responde quando está ativa na conversa.
    if (conversation.status !== "ai_active") return json({ skipped: "IA não está ativa nesta conversa" });

    const { data: config } = await admin
      .from("ai_messaging_config")
      .select("*")
      .eq("org_id", conversation.org_id)
      .maybeSingle();
    if (!config || !config.is_active) return json({ skipped: "IA desativada para a organização" });

    // O número define a abordagem: cada conta de canal pode desligar a IA e
    // ter regras e modo de funil próprios (ver _shared/canal.ts).
    const contaDoCanal = conversation.is_demo ? null : await contaDaConversa(admin, conversation);
    if (contaDoCanal && !contaDoCanal.ai_enabled) {
      return json({ skipped: `IA desligada no canal "${contaDoCanal.label}"` });
    }

    // Horário de atendimento: fora dele a IA fica em silêncio, em qualquer canal.
    // A conversa segue aberta — quem responde é a equipe no próximo expediente.
    const { data: org } = await admin
      .from("organizations")
      .select("timezone")
      .eq("id", conversation.org_id)
      .maybeSingle();
    const timezone = (org?.timezone as string) || "America/Sao_Paulo";

    if (!dentroDoHorario(config.working_hours, timezone)) {
      return json({ skipped: "fora do horário de atendimento", timezone });
    }

    // Janela de contexto: últimas N mensagens (não notas internas), em ordem.
    const windowSize = config.context_window_size ?? 20;
    const { data: history } = await admin
      .from("conversation_messages")
      .select("id, direction, content, is_from_ai, sent_at, is_internal_note, type")
      .eq("conversation_id", conversation_id)
      .eq("is_internal_note", false)
      .order("sent_at", { ascending: false })
      .limit(windowSize);

    const ordered = (history ?? []).slice().reverse();
    const lastInbound = ordered.filter((m) => m.direction === "inbound").at(-1);
    const aiTurns = ordered.filter((m) => m.is_from_ai).length;

    // Cooldown: se a IA acabou de responder, não responde de novo.
    //
    // Protege contra duplicação — o mesmo webhook reentregue, ou o cliente
    // mandando várias mensagens seguidas, dispararia uma resposta por evento e
    // o cliente receberia respostas repetidas em sequência.
    const cooldown = Number(config.cooldown_ms ?? 0);
    if (cooldown > 0) {
      const ultimaIA = ordered.filter((m) => m.is_from_ai).at(-1);
      if (ultimaIA?.sent_at) {
        const desde = Date.now() - new Date(ultimaIA.sent_at as string).getTime();
        if (desde < cooldown) {
          return json({ skipped: "em cooldown", aguardando_ms: cooldown - desde });
        }
      }
    }

    // Perfil por origem do lead (IA > Por origem): instrução extra e modo do funil.
    let origemDoContato: string | null = null;
    if (conversation.contact_id) {
      const { data: ct } = await admin.from("contacts").select("source").eq("id", conversation.contact_id).maybeSingle();
      origemDoContato = (ct?.source as string | null) ?? null;
    }
    const perfilOrigem = await perfilDaOrigem(admin, conversation.org_id as string, origemDoContato);

    // Regras de escalonamento para humano.
    const rules = (config.human_trigger_rules ?? {}) as TriggerRules;
    if (
      lastInbound?.content &&
      shouldEscalate(lastInbound.content, rules, aiTurns, config.max_ai_turns_before_human ?? 0)
    ) {
      await admin
        .from("conversations")
        .update({ status: "human_takeover", updated_at: new Date().toISOString() })
        .eq("id", conversation_id);

      // Avisa o cliente que um humano vai assumir. Sem isso a conversa some do
      // lado dele: a IA para de responder e nada explica o silêncio.
      await registrarNotaIA(admin, {
        orgId: conversation.org_id,
        contactId: conversation.contact_id,
        dealId: conversation.deal_id,
        titulo: "IA transferiu a conversa para a equipe",
        corpo: matchesKeyword(lastInbound.content, rules.keywords)
          ? `O cliente pediu atendimento humano: "${lastInbound.content.slice(0, 160)}"`
          : `Limite de ${config.max_ai_turns_before_human} respostas da IA atingido.`,
        isDemo: conversation.is_demo === true,
      });
      const fallback = (config.fallback_message as string | null)?.trim();
      if (fallback) {
        // Aviso de escalonamento vai sempre em texto: é uma mensagem de sistema.
        const { providerMessageId: fallbackMessageId } = await deliver(admin, conversation, fallback);
        await admin.from("conversation_messages").insert({
          conversation_id,
          org_id: conversation.org_id,
          direction: "outbound",
          content: fallback,
          is_from_ai: true,
          provider_message_id: fallbackMessageId,
          type: "text",
          status: fallbackMessageId ? "sent" : "failed",
          is_demo: conversation.is_demo === true,
        });
        await admin
          .from("conversations")
          .update({
            last_message_at: new Date().toISOString(),
            last_message_preview: fallback.slice(0, 120),
          })
          .eq("id", conversation_id);
      }

      return json({ escalated: true, fallback_enviado: !!fallback });
    }

    // Intenção de compra: escalonamento tem precedência (acima retorna); aqui a
    // IA segue na conversa, mas o time é avisado e o deal pode avançar de etapa.
    const intentRules = rules.purchase_intent;
    const purchaseIntent =
      !!lastInbound?.content && detectPurchaseIntent(lastInbound.content, intentRules);

    if (purchaseIntent && intentRules) {
      const quem = conversation.channel_contact_name || conversation.phone_number;
      await registrarNotaIA(admin, {
        orgId: conversation.org_id,
        contactId: conversation.contact_id,
        dealId: conversation.deal_id,
        titulo: "IA detectou intenção de compra",
        corpo: `"${lastInbound!.content!.slice(0, 200)}"`,
        isDemo: conversation.is_demo === true,
      });

      // Notifica com janela de dedupe: o cliente repetindo "quero comprar" em
      // mensagens seguidas dispararia um aviso por webhook sem esta guarda.
      if (intentRules.notify !== false) {
        const { data: recente } = await admin
          .from("notifications")
          .select("id")
          .eq("org_id", conversation.org_id)
          .eq("type", "intencao_compra")
          .eq("entity_id", conversation.id)
          .gte("created_at", new Date(Date.now() - 60 * 60 * 1000).toISOString())
          .limit(1);

        if (!recente || recente.length === 0) {
          const titulo = "Intenção de compra detectada";
          const corpo = `${quem} demonstrou intenção de compra na conversa: "${lastInbound!.content!.slice(0, 120)}"`;
          if (conversation.assigned_to) {
            await admin.rpc("create_notification", {
              p_org: conversation.org_id,
              p_user: conversation.assigned_to,
              p_event_type: "intencao_compra",
              p_title: titulo,
              p_body: corpo,
              p_entity_type: "conversation",
              p_entity_id: conversation.id,
            });
          } else {
            // Sem dono, o aviso vai para os admins — intenção de compra sem
            // ninguém sabendo é exatamente o que esta regra existe para evitar.
            await admin.rpc("notify_org_admins", {
              p_org: conversation.org_id,
              p_event_type: "intencao_compra",
              p_title: titulo,
              p_body: corpo,
              p_entity_type: "conversation",
              p_entity_id: conversation.id,
            });
          }
        }
      }

      // Move o deal aberto para a etapa configurada. Preferência: o deal já
      // vinculado à conversa; senão, o deal aberto mais recente do contato.
      if (intentRules.move_to_stage_id) {
        let dealAlvo: { id: string; stage_id: string | null } | null = null;
        if (conversation.deal_id) {
          const { data } = await admin
            .from("deals")
            .select("id, stage_id, status")
            .eq("id", conversation.deal_id)
            .eq("org_id", conversation.org_id)
            .maybeSingle();
          if (data && data.status === "open") dealAlvo = data;
        }
        if (!dealAlvo && conversation.contact_id) {
          const { data } = await admin
            .from("deals")
            .select("id, stage_id")
            .eq("org_id", conversation.org_id)
            .eq("contact_id", conversation.contact_id)
            .eq("status", "open")
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          dealAlvo = data;
        }

        // Contato sem negócio nenhum: cria agora, em vez de descartar o sinal
        // mais forte que a conversa deu. Acontece com quem já falava com a
        // empresa antes de a criação automática existir — e é justamente quem
        // não pode escapar do funil. `respeitarConfig: false` porque aqui não é
        // "toda conversa vira negócio": é intenção de compra declarada.
        if (!dealAlvo && conversation.contact_id) {
          const novoId = await garantirNegocioAberto(
            admin,
            conversation.org_id as string,
            conversation.contact_id as string,
            `Intenção de compra — ${conversation.channel_contact_name ?? conversation.phone_number ?? "contato"}`,
            { respeitarConfig: false },
          );
          if (novoId) {
            const { data } = await admin
              .from("deals").select("id, stage_id").eq("id", novoId).maybeSingle();
            dealAlvo = data;
            await admin
              .from("conversations").update({ deal_id: novoId }).eq("id", conversation.id);
          }
        }

        if (dealAlvo && dealAlvo.stage_id !== intentRules.move_to_stage_id) {
          // A etapa precisa ser da mesma org — a config pode ter ficado órfã
          // após uma reconstrução de pipeline.
          const { data: stage } = await admin
            .from("pipeline_stages")
            .select("id, win_probability")
            .eq("id", intentRules.move_to_stage_id)
            .eq("org_id", conversation.org_id)
            .maybeSingle();
          if (stage) {
            await moverNegocio(
              admin, dealAlvo.id, stage.id, "ia",
              `Intenção de compra: "${lastInbound!.content!.slice(0, 120)}"`,
            );
          }
        }
      }

      // Assumir a conversa: tira a IA e devolve sem resposta automática. O
      // agente notificado acima é quem continua o papo.
      if (intentRules.take_over) {
        await admin
          .from("conversations")
          .update({ status: "human_takeover", updated_at: new Date().toISOString() })
          .eq("id", conversation_id);
        await registrarNotaIA(admin, {
          orgId: conversation.org_id,
          contactId: conversation.contact_id,
          dealId: conversation.deal_id,
          titulo: "IA transferiu a conversa para a equipe",
          corpo: "Intenção de compra detectada com a opção de assumir a conversa ligada.",
          isDemo: conversation.is_demo === true,
        });
        return json({ purchase_intent: true, taken_over: true });
      }
    }

    // Base de conhecimento. Produtos NÃO entram mais no prompt (Parte 12):
    // o modelo consulta o catálogo pela ferramenta buscar_produtos quando
    // precisa — prompt menor e catálogo de qualquer tamanho.
    // Base de conhecimento (B10): só os fatos canônicos entram no prompt. FAQs,
    // objeções e documentos são recuperados sob demanda pela ferramenta
    // buscar_conhecimento (busca híbrida full-text + trigram).
    const [fatos, calcom, politicaAgenda, fusoOrg, memoriaRow] = await Promise.all([
      carregarFatosCanonicos(admin, conversation.org_id),
      admin.from("integration_configs").select("config, is_active").eq("org_id", conversation.org_id).eq("provider", "calcom").maybeSingle(),
      carregarPolitica(admin, conversation.org_id),
      fusoDaOrg(admin, conversation.org_id),
      conversation.contact_id ? admin.from("contacts").select("client_memory, first_name").eq("id", conversation.contact_id).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    // Memória do lead (B12): o que a análise pós-conversa já extraiu entra como pista, nunca como fato.
    const memoriaDoLead = blocoDoLead(lerMemoria(memoriaRow.data?.client_memory), conversation.channel_contact_name || memoriaRow.data?.first_name || null);
    // Agenda nativa (B11): quando ligada, a IA consulta horários e marca/remarca/cancela
    // com evidência literal; o link do Cal.com vira fallback quando a agenda está desligada.
    const agendaLigada = politicaAgenda.ai_enabled;

    // Link de agendamento (Parte 11): entra como conhecimento — a IA oferece
    // quando o cliente quer marcar uma reunião.
    const schedulingLink = calcom.data?.is_active
      ? ((calcom.data.config as { scheduling_link?: string } | null)?.scheduling_link ?? "").trim()
      : "";

    // Ações no funil: a IA enxerga as etapas e pode mover o negócio pela
    // ferramenta mover_etapa. A decisão é do modelo, com base na conversa; a
    // configuração diz se pode, para onde e se move ou só sugere.
    const funnelActions = { ...((config.funnel_actions ?? {}) as FunnelActions) };
    if (perfilOrigem && perfilOrigem.funnel_mode !== "inherit") funnelActions.mode = perfilOrigem.funnel_mode;
    // A conta (número) vence a origem: é ela que define a abordagem.
    if (contaDoCanal && contaDoCanal.ai_funnel_mode !== "inherit") funnelActions.mode = contaDoCanal.ai_funnel_mode;
    const funilLigado = funnelActions.enabled !== false;
    let negocioDaConversa: { id: string; stage_id: string | null } | null = null;
    let etapasDoFunil: EtapaDoFunil[] = [];
    if (funilLigado) {
      if (conversation.deal_id) {
        const { data } = await admin
          .from("deals").select("id, stage_id, status")
          .eq("id", conversation.deal_id).eq("org_id", conversation.org_id).maybeSingle();
        if (data && data.status === "open") negocioDaConversa = data;
      }
      if (!negocioDaConversa && conversation.contact_id) {
        const { data } = await admin
          .from("deals").select("id, stage_id")
          .eq("org_id", conversation.org_id).eq("contact_id", conversation.contact_id).eq("status", "open")
          .order("created_at", { ascending: false }).limit(1).maybeSingle();
        negocioDaConversa = data;
      }
      etapasDoFunil = await carregarFunil(admin, conversation.org_id, negocioDaConversa?.stage_id ?? null);
    }
    const etapasPermitidas = etapasQueAIAPodeUsar(etapasDoFunil, funnelActions.allowed_stage_ids ?? []);
    const etapaAtual = etapasDoFunil.find((e) => e.id === negocioDaConversa?.stage_id);
    const instrucaoFunil = funilLigado && etapasPermitidas.length > 0
      ? [
        "",
        "Funil de vendas (etapas em ordem): " + etapasDoFunil.map((e, i) => `${i + 1}. ${e.name}`).join("; ") + ".",
        etapaAtual ? `O negócio deste cliente está na etapa "${etapaAtual.name}".` : "O cliente ainda não tem negócio em etapa definida.",
        "REGRA DO FUNIL: antes de escrever a resposta, avalie se a última mensagem do cliente muda a etapa do negócio. Sinais de avanço: pediu proposta, orçamento ou contrato; disse que quer comprar, fechar ou assinar; marcou reunião; confirmou interesse. Sinais de recuo: desistiu, escolheu outro fornecedor, pediu para não falar mais. Havendo um desses sinais, chame a ferramenta mover_etapa com a etapa mais adequada (para 'quero fechar' ou 'manda o contrato', a etapa mais adiantada da lista) e um motivo curto, e só depois responda.",
        funnelActions.mode === "suggest"
          ? "A ferramenta só registra uma sugestão: a equipe decide. Nunca diga ao cliente que a etapa mudou."
          : "Mova no máximo uma vez por mensagem e nunca comente a etapa com o cliente.",
        etapasPermitidas.length < etapasDoFunil.length ? "Etapas que você pode usar: " + etapasPermitidas.map((e) => e.name).join(", ") + "." : "",
      ].join("\n")
      : "";

    const knowledge = [
      config.system_prompt?.trim() || "",
      "",
      `Você é ${config.agent_name}, atendente virtual. Tom: ${config.agent_tone}. Objetivo: ${config.agent_objective}.`,
      "Responda em português do Brasil, de forma direta e útil. Não invente informações que não estejam na base de conhecimento.",
      "",
      blocoDeVerdade(fatos),
      "\nQuando o cliente levantar uma objeção (preço, prazo, concorrente, dúvida se vale a pena), use buscar_conhecimento com a objeção para achar como a empresa orienta contornar.",
      "\nQuando o cliente perguntar sobre produtos, preços ou o que vendemos, use a ferramenta buscar_produtos para consultar o catálogo antes de responder. Não invente produtos nem preços. Respeite a disponibilidade devolvida pela ferramenta: nunca prometa entrega de item ESGOTADO — diga que está sem estoque, ofereça avisar quando repor e sugira alternativa disponível.",
      agendaLigada ? instrucaoAgenda(politicaAgenda, fusoOrg) : schedulingLink ? `\nPara agendar uma reunião, envie este link ao cliente: ${schedulingLink}` : "",
      instrucaoFunil,
      instrucaoDaOrigem(perfilOrigem),
      instrucaoDaConta(contaDoCanal),
      memoriaDoLead,
      "",
      "Responda apenas com a mensagem final ao cliente, sem raciocínio nem meta-comentário.",
    ]
      .filter(Boolean)
      .join("\n");

    const messages: MensagemIA[] = ordered
      .filter((m) => m.content)
      .map((m) => ({
        role: m.direction === "inbound" ? "user" as const : "assistant" as const,
        content: m.content as string,
      }));
    if (messages.length === 0 || messages[0].role !== "user") {
      // A Messages API da Anthropic exige começar com user.
      messages.unshift({ role: "user", content: lastInbound?.content ?? "Olá" });
    }

    // Ferramenta de catálogo (Parte 12): o modelo busca produtos sob demanda
    // em vez de receber o catálogo inteiro no prompt.
    const tools: FerramentaIA[] = [
      ...FERRAMENTAS_CONHECIMENTO,
      {
        name: "buscar_produtos",
        description:
          "Busca produtos do catálogo por nome, categoria ou características. Use sempre que o cliente perguntar sobre produtos, preços ou o que a empresa vende.",
        parameters: {
          type: "object",
          properties: {
            query: { type: "string", description: "O que o cliente está procurando" },
            limit: { type: "number", description: "Máximo de resultados (padrão: 5)" },
          },
          required: ["query"],
        },
      },
    ];

    if (agendaLigada) tools.push(...FERRAMENTAS_AGENDA);

    if (instrucaoFunil) {
      tools.push({
        name: "mover_etapa",
        description:
          "Move o negócio deste cliente para outra etapa do funil de vendas quando a conversa mostra que ele avançou ou recuou. Informe a etapa pelo nome exato e um motivo curto.",
        parameters: {
          type: "object",
          properties: {
            etapa: { type: "string", description: "Nome exato da etapa de destino" },
            motivo: { type: "string", description: "Por que o negócio deve ir para essa etapa, em uma frase" },
          },
          required: ["etapa", "motivo"],
        },
      });
    }

    let movimentoFeito = false;
    const moverEtapaPelaIA = async (args: Record<string, unknown>): Promise<string> => {
      const pedida = chave(String(args.etapa ?? ""));
      const motivo = String(args.motivo ?? "").slice(0, 300).trim() || null;
      const destino = etapasPermitidas.find((e) => chave(e.name) === pedida)
        ?? etapasPermitidas.find((e) => chave(e.name).includes(pedida) || pedida.includes(chave(e.name)));
      if (!destino) return `Etapa não encontrada. Use uma destas: ${etapasPermitidas.map((e) => e.name).join(", ")}.`;
      if (movimentoFeito) return "O negócio já foi movido nesta mensagem. Siga a conversa.";

      let dealId = negocioDaConversa?.id ?? null;
      if (!dealId && conversation.contact_id) {
        dealId = await garantirNegocioAberto(
          admin, conversation.org_id as string, conversation.contact_id as string,
          conversation.channel_contact_name ?? conversation.phone_number ?? "Negócio",
          { respeitarConfig: false },
        );
        if (dealId) await admin.from("conversations").update({ deal_id: dealId }).eq("id", conversation.id);
      }
      if (!dealId) return "Este cliente não tem negócio aberto. Siga a conversa normalmente.";
      if (negocioDaConversa?.stage_id === destino.id) return `O negócio já está em "${destino.name}".`;

      movimentoFeito = true;
      if (funnelActions.mode === "suggest") {
        await registrarNotaIA(admin, {
          orgId: conversation.org_id, contactId: conversation.contact_id, dealId,
          titulo: `IA sugeriu mover para ${destino.name}`,
          corpo: motivo ?? "Sem motivo informado.",
          isDemo: conversation.is_demo === true,
        });
        const aviso = {
          p_event_type: "sugestao_etapa",
          p_title: `IA sugere mover para ${destino.name}`,
          p_body: `${conversation.channel_contact_name || conversation.phone_number}: ${motivo ?? ""}`.slice(0, 200),
          p_entity_type: "deal",
          p_entity_id: dealId,
        };
        if (conversation.assigned_to) {
          await admin.rpc("create_notification", { p_org: conversation.org_id, p_user: conversation.assigned_to, ...aviso });
        } else {
          await admin.rpc("notify_org_admins", { p_org: conversation.org_id, ...aviso });
        }
        return `Sugestão registrada para a equipe: mover para "${destino.name}". Não diga ao cliente que a etapa mudou.`;
      }

      const moveu = await moverNegocio(admin, dealId, destino.id, "ia", motivo);
      if (!moveu) return "Não foi possível mover agora. Siga a conversa normalmente.";
      negocioDaConversa = { id: dealId, stage_id: destino.id };
      return `Negócio movido para "${destino.name}". Não comente a etapa com o cliente; apenas continue a conversa.`;
    };

    let duvidaRegistrada = false;
    let salvamentosAgenda = 0;
    const executarFerramenta = async (nome: string, args: Record<string, unknown>): Promise<string> => {
      if (nome === "mover_etapa") return moverEtapaPelaIA(args);
      if (nome === "buscar_conhecimento") return buscarConhecimento(admin, conversation.org_id, args);
      if (["consultar_disponibilidade", "agendar_reuniao", "remarcar_reuniao", "cancelar_reuniao"].includes(nome)) {
        const resultado = await executarFerramentaAgenda(admin, {
          orgId: conversation.org_id, conversationId: conversation.id, contactId: conversation.contact_id ?? null, dealId: conversation.deal_id ?? null,
          sourceMessageId: lastInbound?.id ?? null,
          mensagensDoLead: ordered.filter((m) => m.direction === "inbound" && m.content).map((m) => m.content as string),
          nomeContato: conversation.channel_contact_name || "cliente",
        }, nome, args);
        if (nome !== "consultar_disponibilidade" && agendamentoFoiSalvo(resultado)) salvamentosAgenda++;
        return resultado;
      }
      if (nome === "registrar_duvida") {
        duvidaRegistrada = true;
        return registrarDuvida(admin, { orgId: conversation.org_id, conversationId: conversation.id, contactId: conversation.contact_id ?? null }, args);
      }
      if (nome !== "buscar_produtos") return "Ferramenta desconhecida.";
      // Vírgulas e parênteses quebrariam a sintaxe do filtro `or` do PostgREST.
      const query = String(args.query ?? "").replace(/[,()]/g, " ").trim();
      const limit = Math.min(10, Math.max(1, Number(args.limit) || 5));

      let q = admin
        .from("products")
        .select("name, description, price, currency, custom_fields, track_stock, stock_quantity, stock_minimum_alert")
        .eq("org_id", conversation.org_id)
        .eq("is_active", true)
        .limit(limit);
      if (query) q = q.or(`name.ilike.%${query}%,description.ilike.%${query}%`);

      const { data: encontrados, error } = await q;
      if (error) return "Não foi possível consultar o catálogo agora.";
      if (!encontrados || encontrados.length === 0) {
        return query
          ? `Nenhum produto encontrado para "${query}". Diga ao cliente que vai verificar com a equipe.`
          : "Nenhum produto ativo no catálogo.";
      }
      /**
       * Disponibilidade em palavras, não em número cru.
       *
       * A IA vendia produto esgotado com naturalidade: a ferramenta devolvia
       * nome, descrição e preço, e o controle de estoque do CRM não chegava até
       * ela. Agora chega — como rótulo, porque a quantidade exata é dado interno
       * e não precisa ir para a conversa do cliente.
       *
       * Produto sem `track_stock` não ganha rótulo: quem não controla estoque
       * (serviço, consultoria) não deve ouvir a IA falando em unidades.
       */
      const disponibilidade = (p: Record<string, unknown>): string | undefined => {
        if (!p.track_stock) return undefined;
        const qtd = Number(p.stock_quantity ?? 0);
        const minimo = Number(p.stock_minimum_alert ?? 0);
        if (qtd <= 0) return "ESGOTADO";
        if (minimo > 0 && qtd <= minimo) return "últimas unidades";
        return "disponível";
      };

      const semEstoque = encontrados.some(
        (p) => disponibilidade(p as Record<string, unknown>) === "ESGOTADO",
      );

      return JSON.stringify({
        produtos: encontrados.map((p) => ({
          nome: p.name,
          descricao: p.description ?? undefined,
          preco: new Intl.NumberFormat("pt-BR", { style: "currency", currency: (p.currency as string) ?? "BRL" }).format(Number(p.price ?? 0)),
          disponibilidade: disponibilidade(p as Record<string, unknown>),
        })),
        instrucao: semEstoque
          ? "Há item ESGOTADO na lista. NAO prometa prazo nem venda desse item: diga que está sem estoque no momento, ofereça avisar quando chegar e sugira uma alternativa disponível, se houver."
          : undefined,
      });
    };

    const parametrosIA: Parameters<typeof chamarIA>[0] = {
      organizacao: { admin, orgId: conversation.org_id },
      tarefa: "chat",
      maxTokens: 1024,
      system: knowledge,
      messages,
      tools,
      executarFerramenta,
    };
    let reply = (await chamarIA(parametrosIA)).texto.trim();

    if (!reply) return json({ skipped: "IA não gerou resposta" });

    // Se o modelo afirmou sucesso sem chamar a ferramenta, repete uma vez com
    // a ação correspondente obrigatória. A trava abaixo continua valendo caso
    // a ferramenta recuse ou a gravação falhe.
    const acaoAusente = agendaLigada && !confirmacaoAgendaPermitida(reply, salvamentosAgenda)
      ? acaoDaAfirmacaoAgenda(reply)
      : null;
    if (acaoAusente) {
      console.error(`[ai-reply] ${acaoAusente} ausente; tentando novamente com a ferramenta obrigatória; conversa ${conversation.id}.`);
      try {
        reply = (await chamarIA({
          ...parametrosIA,
          system: `${knowledge}\nRECUPERAÇÃO OBRIGATÓRIA: você afirmou uma alteração na agenda sem executá-la. Agora chame ${acaoAusente} antes de responder. Não confirme se o resultado não tiver ok: true e reuniao_id.`,
          forcarFerramenta: acaoAusente,
        })).texto.trim();
      } catch (e) {
        console.error(`[ai-reply] recuperação de ${acaoAusente} falhou: ${e instanceof Error ? e.message : String(e)}`);
      }
    }

    if (!reply) return json({ skipped: "IA não gerou resposta após recuperação da agenda" });

    // Trava determinística fora do modelo: texto de sucesso exige gravação com id.
    if (agendaLigada && !confirmacaoAgendaPermitida(reply, salvamentosAgenda)) {
      console.error(`[ai-reply] confirmação de agenda bloqueada sem reunião salva; conversa ${conversation.id}, mensagem ${lastInbound?.id ?? "desconhecida"}.`);
      reply = "Não consegui concluir a alteração na agenda agora. Vou verificar com a equipe e retorno por aqui.";
    }

    // Rede de segurança: a IA prometeu confirmar com a equipe mas não chamou
    // registrar_duvida. A promessa ao cliente precisa virar pendência sempre.
    if (!duvidaRegistrada && PROMETE_CONFIRMAR.test(reply) && lastInbound?.content) {
      await registrarDuvida(admin, { orgId: conversation.org_id, conversationId: conversation.id, contactId: conversation.contact_id ?? null }, {
        pergunta: String(lastInbound.content), contexto: `Registrada automaticamente: a IA respondeu "${reply.slice(0, 200)}"`,
      });
    }

    // Respeita o delay configurado antes de responder (parecer mais humano).
    const delay = Number(config.response_delay_ms ?? 0);
    if (delay > 0) await new Promise((r) => setTimeout(r, Math.min(delay, 8000)));

    // Voz da agente: responde em áudio quando configurado. No modo padrão
    // ('reply_to_audio') só espelha o cliente — se ele mandou áudio, recebe áudio.
    const querVoz =
      config.voice_enabled === true &&
      (config.voice_response_mode === "always" || lastInbound?.type === "audio");

    let audioBytes: Uint8Array | null = null;
    // Conversa demo nunca entrega áudio (deliver simula) — gerar TTS aqui só
    // queimaria crédito do ElevenLabs por um arquivo que ninguém recebe.
    if (querVoz && conversation.is_demo !== true) {
      audioBytes = await gerarAudioDaResposta(
        reply,
        (config.voice_id as string | null) ?? "",
        await resolverChaveElevenLabs(admin, conversation.org_id as string),
      );
    }

    const { providerMessageId, comoAudio } = await deliver(admin, conversation, reply, audioBytes);

    // Guarda o áudio enviado só quando o provedor o aceitou: em fallback para
    // texto, um media_url apontando para áudio não entregue enganaria a timeline.
    let mediaPath: string | null = null;
    if (comoAudio && audioBytes) {
      mediaPath = await salvarAudioNoBucket(
        admin, conversation.org_id, conversation_id, audioBytes,
        `ai-${Date.now()}.mp3`, "audio/mpeg",
      );
    }

    // `content` recebe o texto mesmo no envio em áudio: é o que alimenta o
    // contexto das próximas rodadas e a transcrição exibida na timeline.
    const { error: erroAoGravar } = await gravarMensagemDoCrm(admin, {
      conversation_id,
      org_id: conversation.org_id,
      direction: "outbound",
      content: reply,
      media_url: mediaPath,
      is_from_ai: true,
      provider_message_id: providerMessageId,
      type: comoAudio ? "audio" : "text",
      status: providerMessageId ? "sent" : "failed",
      // Resposta simulada em conversa demo é dado demo: o "Limpar demonstração"
      // precisa removê-la e os counts do clear precisam bater.
      is_demo: conversation.is_demo === true,
    });
    // A resposta já saiu: sem o registro ela some do histórico que a IA lê na próxima rodada.
    if (erroAoGravar) console.error(`[ai-reply] resposta enviada e não gravada: ${erroAoGravar.message}`);

    await admin
      .from("conversations")
      .update({
        last_message_at: new Date().toISOString(),
        last_message_preview: reply.slice(0, 120),
        updated_at: new Date().toISOString(),
      })
      .eq("id", conversation_id);

    // Análise pós-conversa (B12): roda depois de responder, sem segurar a resposta.
    // A própria function decide se é a 1ª mensagem ou múltiplo de N.
    const analise = fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/analyze-conversation`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
      body: JSON.stringify({ conversation_id: conversation.id }),
    }).catch((e) => console.error("[ai-reply] analyze-conversation:", e instanceof Error ? e.message : e));
    const runtime = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
    if (runtime?.waitUntil) runtime.waitUntil(analise); else await analise;

    return json({ ok: true, replied: reply, como_audio: comoAudio, purchase_intent: purchaseIntent, moved: movimentoFeito });
  } catch (err) {
    if (err instanceof ErroIA) return json({ error: err.publico }, err.status);
    return json({ error: err instanceof Error ? err.message : "Erro inesperado" }, 500);
  }
});
