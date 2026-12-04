// Dispara uma campanha de WhatsApp pelos provedores oficiais: Meta e Zernio.
//
// Carrega os destinatários pendentes, personaliza a mensagem por contato e envia,
// atualizando o status de cada destinatário e o contador da campanha.
//
// Quem chama (revisão de lançamento, P2-9):
//  - o administrador, pelo botão Disparar (campaign_id no corpo);
//  - o cron, a cada 5 min (x-cron-secret), para as campanhas "scheduled" com a
//    hora vencida. Antes a data de agendamento era gravada e ignorada.
//
// Regra de negócio do Sprint 7: campanhas valem para Meta Oficial e Zernio.
// A Evolution fica bloqueada: é API não oficial, sujeita a bloqueio por spam.
//
// Sobre templates: a Meta não permite mensagem livre para abrir conversa de negócio.
//  - Zernio: template é sempre obrigatório (a API recusa com TEMPLATE_REQUIRED).
//  - Meta: se a campanha tem template_name, envia como template; senão mantém o
//    envio de texto livre, que só entrega dentro da janela de 24h.
// Variáveis: a campanha guarda em `variables` qual dado do contato preenche cada
// {{n}} do template (ver _shared/campanha.ts). Campanha antiga, sem esse mapa,
// tira os valores dos {{nome}} e {{empresa}} de message_template, na ordem.
//
// Todo envio aceito pelo provedor entra no histórico da conversa do contato: na
// hora, se a conversa já existe; ou quando o lead responder e ela nascer.
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { type ContaCanal, contasDaOrg, zernioAccountIdDaConta } from "../_shared/canal.ts";
import {
  agendadaVencida, CAMPANHA_TRAVADA_MS, type ContatoComDestino, type ContatoDaCampanha, destinoEhDoContato, lerVariaveis,
  mapaDeVariaveisInvalido, motivoParaNaoEnviar, parametrosDaCampanha, parametrosDoTexto, textoDaCampanha, variavelVazia,
} from "../_shared/campanha.ts";
import { gravarEnvioNaConversaExistente } from "../_shared/historicoDeEnvio.ts";
import {
  acessoAosTemplates, type CanalOficial, enviarTemplate, GRAPH_VERSION, listarTemplates, type ProvedorOficial, renderTemplate,
  ZERNIO_API,
} from "../_shared/templateWhatsapp.ts";
import { chamadaInterna, cronAutorizado } from "../_shared/seguranca.ts";
import { usuarioAprovado } from "../_shared/usuario.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
/** Campanhas vencidas por rodada do cron: cada uma pode levar minutos. */
const CAMPANHAS_POR_RODADA = 3;

const SELECAO = "id, org_id, message_template, variables, status, channel, provider, template_name, template_language, started_at, scheduled_at, is_demo";

interface Campanha {
  id: string;
  org_id: string;
  message_template: string;
  /** Mapa das variáveis do template (ver _shared/campanha.ts); vazio em campanha antiga. */
  variables: unknown;
  status: string;
  channel: string | null;
  provider: string | null;
  template_name: string | null;
  template_language: string | null;
  started_at: string | null;
  scheduled_at: string | null;
  is_demo: boolean | null;
}

interface Resultado {
  status: number;
  body: Record<string, unknown>;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

interface ContatoDoDestinatario extends ContatoComDestino {
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  company?: { name?: string | null } | null;
}

/**
 * Corpo do template aprovado, lido no provedor: é dele que sai o texto gravado
 * no histórico, e é por ele que se sabe se as variáveis da campanha ainda batem.
 * Se o provedor não respondeu ou o template não veio na lista, devolve corpo
 * null e o envio segue: o provedor é quem recusa, destinatário a destinatário.
 */
async function corpoDoTemplateAprovado(
  admin: SupabaseClient, orgId: string, provider: ProvedorOficial, conta: ContaCanal,
  template: { nome: string; idioma: string }, variaveisDaCampanha: number,
): Promise<{ corpo: string | null } | { erro: string }> {
  const acesso = await acessoAosTemplates(admin, orgId, provider, conta);
  if ("erro" in acesso) {
    console.error(`[campaign-dispatcher] templates de ${orgId} não foram lidos: ${acesso.erro}`);
    return { corpo: null };
  }
  const lista = await listarTemplates(acesso);
  if ("erro" in lista) {
    console.error(`[campaign-dispatcher] templates de ${orgId} não foram lidos: ${lista.erro}`);
    return { corpo: null };
  }
  const achado = lista.templates.find((t) => t.name === template.nome && t.language === template.idioma);
  if (!achado) return { corpo: null };
  if (achado.status !== "APPROVED") {
    return { erro: `O template "${template.nome}" não está aprovado pelo WhatsApp (situação: ${achado.status}).` };
  }
  if (variaveisDaCampanha > 0 && achado.param_count !== variaveisDaCampanha) {
    return { erro: `O template "${template.nome}" mudou: agora espera ${achado.param_count} variável(is) e a campanha tem ${variaveisDaCampanha}. Crie a campanha de novo.` };
  }
  return { corpo: achado.body_text };
}

interface EnvioDaCampanha {
  ok: boolean;
  providerMessageId?: string | null;
  providerConversationId?: string | null;
  motivo?: string;
}

/** Texto livre pela API Oficial: só entrega dentro da janela de 24h. */
async function enviarTextoPelaMeta(
  meta: { phone_number_id: string; access_token: string }, destino: string, texto: string,
): Promise<EnvioDaCampanha> {
  const resp = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${meta.phone_number_id}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${meta.access_token}` },
    body: JSON.stringify({ messaging_product: "whatsapp", to: destino, type: "text", text: { body: texto } }),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    return { ok: false, motivo: err?.error?.error_user_msg ?? err?.error?.message ?? `Meta respondeu ${resp.status}` };
  }
  const result = await resp.json().catch(() => ({}));
  return { ok: true, providerMessageId: result?.messages?.[0]?.id ?? null };
}

/** Texto livre pelo Zernio, nos canais que não exigem template (Instagram, Messenger...). */
async function enviarTextoPeloZernio(
  zernio: { apiKey: string; accountId: string }, destino: string, texto: string,
): Promise<EnvioDaCampanha> {
  const resp = await fetch(`${ZERNIO_API}/inbox/conversations`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${zernio.apiKey}` },
    body: JSON.stringify({ accountId: zernio.accountId, participantId: destino, message: texto }),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    return { ok: false, motivo: typeof err?.error === "string" ? err.error : `Zernio respondeu ${resp.status}` };
  }
  const result = await resp.json().catch(() => ({}));
  const conversa = result?.conversation ?? result;
  return {
    ok: true,
    providerMessageId: result?.message?._id ?? result?.messageId ?? null,
    providerConversationId: conversa?._id ?? conversa?.id ?? result?.conversationId ?? null,
  };
}

/** Envia os destinatários pendentes de uma campanha. Mesmo caminho para o botão e para o cron. */
async function dispararCampanha(admin: SupabaseClient, campaign: Campanha): Promise<Resultado> {
  const motivo = motivoParaNaoEnviar(campaign, new Date());
  if (motivo) return { status: 409, body: { error: motivo } };

  const provider = campaign.provider ?? "meta_official";
  const channel = campaign.channel ?? "whatsapp";
  if (provider !== "meta_official" && provider !== "zernio") {
    return { status: 400, body: { error: "Campanhas em massa só são permitidas na API Oficial (Meta) ou no Zernio." } };
  }
  // A Graph API só entrega mensagem de negócio nesses três canais.
  if (provider === "meta_official" && !["whatsapp", "instagram", "facebook"].includes(channel)) {
    return { status: 400, body: { error: `A API Oficial (Meta) não entrega no canal ${channel}. Use o Zernio.` } };
  }

  // ---- Conta que envia, antes de marcar a campanha como "sending" ----
  // Campanha inicia conversa: só uma conta de papel "ativo" (ou "ambos") pode
  // disparar. Conta passiva nunca prospecta (ver _shared/canal.ts).
  let metaConfig: { phone_number_id: string; access_token: string } | null = null;
  let zernio: { apiKey: string; accountId: string } | null = null;

  const [conta] = await contasDaOrg(admin, campaign.org_id, {
    provider, channel: provider === "zernio" ? channel : "whatsapp", papel: "ativo",
  });
  if (!conta) {
    return {
      status: 400,
      body: {
        error: provider === "meta_official"
          ? "Nenhum número da API Oficial (Meta) com papel ativo para disparar campanhas."
          : `Nenhuma conta de ${channel} no Zernio com papel ativo para disparar campanhas.`,
      },
    };
  }

  if (provider === "meta_official") {
    if (!conta.meta) return { status: 400, body: { error: "Nenhuma instância Meta ativa" } };
    metaConfig = conta.meta;
  } else {
    if (!conta.zernio) return { status: 400, body: { error: "Zernio não configurado para esta organização." } };

    // Só o WhatsApp exige template: nos demais canais o Zernio abre a conversa
    // com texto livre.
    if (channel === "whatsapp" && (!campaign.template_name || !campaign.template_language)) {
      return {
        status: 400,
        body: {
          error: "Campanha de WhatsApp pelo Zernio exige um template aprovado: o WhatsApp "
            + "não permite mensagem livre para iniciar conversa.",
        },
      };
    }

    const accountId = await zernioAccountIdDaConta(conta, channel);
    if (!accountId) {
      return { status: 400, body: { error: `Nenhuma conta de ${channel} conectada no Zernio.` } };
    }
    zernio = { apiKey: conta.zernio.api_key, accountId };
  }

  // ---- Variáveis e template, antes de marcar a campanha como "sending" ----
  // Campanha com mapa de variáveis: cada {{n}} do template recebe o dado escolhido
  // na tela. Sem mapa (campanha antiga ou texto livre), os valores saem dos
  // {{nome}} e {{empresa}} de message_template.
  if (mapaDeVariaveisInvalido(campaign.variables)) {
    return { status: 400, body: { error: "As variáveis desta campanha estão num formato que o disparo não reconhece. Crie a campanha de novo." } };
  }
  const variaveis = lerVariaveis(campaign.variables);
  const comTemplate = Boolean(campaign.template_name) && (provider === "meta_official" || channel === "whatsapp");
  const template = { nome: campaign.template_name ?? "", idioma: campaign.template_language ?? "pt_BR" };
  let corpoDoTemplate: string | null = null;
  if (comTemplate) {
    const lido = await corpoDoTemplateAprovado(admin, campaign.org_id, provider, conta, template, variaveis.length);
    if ("erro" in lido) return { status: 400, body: { error: lido.erro } };
    corpoDoTemplate = lido.corpo;
  }

  // Reserva atômica: o UPDATE só vale se a campanha ainda estiver no estado
  // que foi lido. Cron e botão (ou duas rodadas do cron) podem ler a mesma
  // campanha; só um deles muda o status, o outro recebe 409 e não reenvia.
  const agoraISO = new Date().toISOString();
  let reserva = admin
    .from("campaigns")
    .update({ status: "sending", started_at: agoraISO, updated_at: agoraISO })
    .eq("id", campaign.id)
    .eq("status", campaign.status);
  if (campaign.status === "sending") {
    reserva = campaign.started_at ? reserva.eq("started_at", campaign.started_at) : reserva.is("started_at", null);
  }
  const { data: reservada, error: erroReserva } = await reserva.select("id");
  if (erroReserva) return { status: 500, body: { error: `Não deu para reservar a campanha: ${erroReserva.message}` } };
  if (!reservada?.length) return { status: 409, body: { error: "Campanha já está em envio." } };

  const { data: recipients } = await admin
    .from("campaign_recipients")
    .select("id, contact_id, phone_number, channel_contact_id, contact:contacts(org_id, first_name, last_name, email, phone, whatsapp_phone, custom_fields, company:companies(name))")
    .eq("campaign_id", campaign.id)
    .eq("status", "pending");

  // O texto do histórico sai do corpo aprovado no provedor. Se não deu para ler,
  // vale o corpo gravado com a campanha (só quando ela tem mapa de variáveis).
  const corpo = corpoDoTemplate ?? (variaveis.length ? campaign.message_template : null);
  const canalDoTemplate: CanalOficial = provider === "meta_official"
    ? { provider, meta: metaConfig! }
    : { provider, zernio: { api_key: zernio!.apiKey, profile_id: conta.zernio!.profile_id, account_id: zernio!.accountId } };

  let sent = 0;
  let failed = 0;

  for (const recipient of recipients ?? []) {
    const contato = recipient.contact as ContatoDoDestinatario | null;
    // WhatsApp continua endereçando por telefone; os demais canais usam o
    // identificador da plataforma gravado na criação da campanha.
    const destination: string = channel === "whatsapp"
      ? recipient.phone_number
      : (recipient.channel_contact_id ?? recipient.phone_number);
    const dados: ContatoDaCampanha = {
      first_name: contato?.first_name,
      last_name: contato?.last_name,
      email: contato?.email,
      telefone: contato?.whatsapp_phone ?? contato?.phone,
      empresa: contato?.company?.name,
    };
    const params = variaveis.length ? parametrosDaCampanha(variaveis, dados) : parametrosDoTexto(campaign.message_template, dados);
    const text = comTemplate && corpo ? renderTemplate(corpo, params) : textoDaCampanha(campaign.message_template, dados);

    let envio: EnvioDaCampanha;
    const vazia = comTemplate ? variavelVazia(params) : null;
    if (contato && !destinoEhDoContato(contato, { orgId: campaign.org_id, destino: destination, canal: channel })) {
      // O destino e o contato vêm de colunas diferentes do destinatário. Se não
      // forem a mesma pessoa, os dados de um contato iriam para o número de outro.
      envio = { ok: false, motivo: "O número deste destinatário não é o do contato ligado a ele. O envio não saiu." };
    } else if (vazia !== null) {
      // O WhatsApp recusa template com variável vazia, com uma mensagem que não
      // diz qual: aqui o motivo fica claro e o envio nem é tentado.
      envio = { ok: false, motivo: `A variável {{${vazia}}} ficou vazia para este contato. Preencha o dado no contato ou defina um texto reserva na campanha.` };
    } else if (comTemplate) {
      envio = await enviarTemplate(canalDoTemplate, destination, template, params);
    } else if (provider === "meta_official") {
      envio = await enviarTextoPelaMeta(metaConfig!, destination, text);
    } else {
      envio = await enviarTextoPeloZernio(zernio!, destination, text);
    }

    if (envio.ok) {
      const enviadoEm = new Date().toISOString();
      // O disparo entra no histórico: na conversa que o contato já tem ou, se
      // ainda não tem, quando ele responder (ver _shared/historicoDeEnvio.ts).
      const conversationId = await gravarEnvioNaConversaExistente(admin, {
        orgId: campaign.org_id,
        contaId: conta.id,
        provider,
        canal: channel,
        destino: destination,
        conteudo: text,
        providerMessageId: envio.providerMessageId ?? null,
        enviadoEm,
      });
      await admin
        .from("campaign_recipients")
        .update({
          status: "sent",
          sent_at: enviadoEm,
          sent_content: text,
          provider_message_id: envio.providerMessageId ?? null,
          conversation_id: conversationId,
          channel_account_id: conta.id,
        })
        .eq("id", recipient.id);
      sent++;
    } else {
      await admin
        .from("campaign_recipients")
        .update({ status: "failed", error_msg: (envio.motivo ?? "Falha no envio").slice(0, 500) })
        .eq("id", recipient.id);
      failed++;
    }
  }

  // Conta pelo banco, não pela execução: numa retomada, `sent` só tem a parte
  // enviada agora.
  const { count: totalEnviados } = await admin
    .from("campaign_recipients")
    .select("id", { count: "exact", head: true })
    .eq("campaign_id", campaign.id)
    .eq("status", "sent");

  await admin
    .from("campaigns")
    .update({
      status: "completed",
      completed_at: new Date().toISOString(),
      sent_count: totalEnviados ?? sent,
      updated_at: new Date().toISOString(),
    })
    .eq("id", campaign.id);

  return { status: 200, body: { ok: true, provider, sent, failed } };
}

/** Campanha agendada que não pode sair: pausa e avisa os administradores. */
async function pausarComMotivo(admin: SupabaseClient, campaign: Campanha, motivo: string) {
  const { error } = await admin
    .from("campaigns")
    .update({ status: "paused", updated_at: new Date().toISOString() })
    .eq("id", campaign.id)
    .eq("status", campaign.status);
  if (error) {
    console.error(`[campaign-dispatcher] pausar ${campaign.id}: ${error.message}`);
    return;
  }
  const { error: erroAviso } = await admin.rpc("notify_org_admins", {
    p_org: campaign.org_id,
    p_event_type: "campanha_pausada",
    p_title: "Campanha agendada não saiu",
    p_body: `${motivo} Corrija em Configurações > Campanhas e clique em Disparar.`,
    p_entity_type: "campaign",
    p_entity_id: campaign.id,
  });
  if (erroAviso) console.error(`[campaign-dispatcher] aviso da campanha ${campaign.id}: ${erroAviso.message}`);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // ---- Cron: campanhas agendadas com a hora vencida, uma por vez; e as que
    // ficaram em "sending" por mais de 10 min (function que estourou o tempo),
    // que ninguém mais olha quando o envio é agendado ----
    if (chamadaInterna(req) || await cronAutorizado(req, admin)) {
      const agora = new Date();
      const limiteTravada = new Date(agora.getTime() - CAMPANHA_TRAVADA_MS).toISOString();
      const { data: vencidas, error } = await admin
        .from("campaigns")
        .select(SELECAO)
        .or(`and(status.eq.scheduled,scheduled_at.lte.${agora.toISOString()}),and(status.eq.sending,started_at.lt.${limiteTravada})`)
        .eq("is_demo", false)
        .order("scheduled_at", { nullsFirst: false })
        .limit(CAMPANHAS_POR_RODADA);
      if (error) return json({ error: `Não deu para listar as campanhas agendadas: ${error.message}` }, 500);

      const resultados: Record<string, unknown>[] = [];
      for (const c of (vencidas ?? []) as Campanha[]) {
        if (c.status === "scheduled" && !agendadaVencida(c, agora)) continue;
        try {
          const r = await dispararCampanha(admin, c);
          if (r.status === 400) {
            // Campanha que não passa na validação (sem conta ativa, sem template)
            // sairia da fila só com log e ocuparia uma vaga a cada 5 min para
            // sempre. Pausa, e o admin recebe o motivo para corrigir e disparar.
            await pausarComMotivo(admin, c, String(r.body.error));
          } else if (r.status !== 200) {
            console.error(`[campaign-dispatcher] campanha ${c.id}: ${String(r.body.error)}`);
          }
          resultados.push({ id: c.id, http: r.status, ...r.body });
        } catch (e) {
          // Uma campanha com erro de rede ou de banco não derruba a rodada.
          const msg = e instanceof Error ? e.message : String(e);
          console.error(`[campaign-dispatcher] campanha ${c.id} falhou: ${msg}`);
          resultados.push({ id: c.id, http: 500, error: msg });
        }
      }
      return json({ ok: true, processadas: resultados.length, resultados });
    }

    // ---- Botão Disparar: administrador aprovado da organização da campanha ----
    const acesso = await usuarioAprovado(req, admin, { exigirAdmin: true });
    if (!acesso.ok) return json({ error: acesso.erro }, acesso.status);

    const { campaign_id } = await req.json().catch(() => ({}));
    if (!campaign_id) return json({ error: "Informe campaign_id." }, 400);

    const { data: campaign } = await admin
      .from("campaigns")
      .select(SELECAO)
      .eq("id", campaign_id)
      .maybeSingle();
    if (!campaign) return json({ error: "Campanha não encontrada" }, 404);
    if ((campaign as Campanha).org_id !== acesso.orgId) return json({ error: "Sem acesso a esta campanha" }, 403);

    const r = await dispararCampanha(admin, campaign as Campanha);
    return json(r.body, r.status);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Erro inesperado" }, 500);
  }
});
