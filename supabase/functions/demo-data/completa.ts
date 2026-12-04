// Demonstração cobrindo a plataforma inteira (30/10/2026).
//
// index.ts semeia o núcleo do CRM (empresas, contatos, negócios, conversas,
// e-mails, NPS, metas). Aqui entra o resto, para cada tela ter o que mostrar:
// canais de WhatsApp, etiquetas e grupos, leads de campanha, agenda,
// conhecimento da IA, perfis por origem, formulário, modelos e sequência de
// e-mail, campanha e modelo de WhatsApp, ligações, regras de pontuação,
// notificações, histórico de automações e uma reunião com ata.
//
// Regras:
// - toda linha nasce com is_demo = true; a limpeza apaga só essas;
// - nada dispara: campanhas concluídas, sequência e formulário desligados,
//   reuniões futuras com lembrete já dado, canais sem credencial (o envio real
//   e as rotinas de status ignoram canal de demonstração);
// - configuração que é única por empresa (regras de pontuação, perfil por
//   origem) só entra se a empresa ainda não tem a dela.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

type Admin = SupabaseClient;

export interface ReferenciasDemo {
  orgId: string;
  userId: string;
  contactIds: string[];
  dealIds: string[];
  productIds: string[];
  automationIds: string[];
  convIds: string[];
}

const dias = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
const dataSo = (n: number) => dias(n).slice(0, 10);

async function inserir<T extends Record<string, unknown>>(
  admin: Admin, tabela: string, linhas: T[], rotulo: string,
): Promise<string[]> {
  if (linhas.length === 0) return [];
  const { data, error } = await admin.from(tabela).insert(linhas).select("id");
  if (error) throw new Error(`Falha ao inserir ${rotulo}: ${error.message}`);
  return (data ?? []).map((r) => r.id as string);
}

// ---- Canais -------------------------------------------------------------------

/** Contas de canal de demonstração (Zernio fictício, sem credencial). */
export const CANAIS_DEMO = [
  { chave: "comercial", channel: "whatsapp", label: "WhatsApp Comercial (demonstração)", role: "ambos", ai_enabled: true },
  { chave: "posvenda", channel: "whatsapp", label: "WhatsApp Pós-venda (demonstração)", role: "passivo", ai_enabled: false },
  { chave: "instagram", channel: "instagram", label: "Instagram (demonstração)", role: "passivo", ai_enabled: true },
] as const;

export type ChaveCanal = (typeof CANAIS_DEMO)[number]["chave"];

export async function semearCanais(admin: Admin, orgId: string): Promise<Record<ChaveCanal, string>> {
  const agora = new Date().toISOString();
  const ids = await inserir(admin, "channel_accounts", CANAIS_DEMO.map((c) => ({
    org_id: orgId, is_demo: true, provider: "zernio", channel: c.channel,
    zernio_account_id: `demo-${c.chave}-${orgId.slice(0, 8)}`, label: c.label, role: c.role,
    ai_enabled: c.ai_enabled, notifications_default: false, is_active: true,
    provider_status: "ok", provider_status_detail: "Canal de demonstração", provider_checked_at: agora,
  })), "canais");
  return Object.fromEntries(CANAIS_DEMO.map((c, i) => [c.chave, ids[i]])) as Record<ChaveCanal, string>;
}

// ---- Leads de campanha -----------------------------------------------------------

/** Origem e campanha de cada lead: alimenta "Leads por anúncio ou campanha". */
export const ORIGENS = [
  { source: "instagram_ads", utm_source: "instagram", utm_medium: "cpc", utm_campaign: "Instagram · Bosque Azul 2 dormitórios" },
  { source: "facebook_ads", utm_source: "facebook", utm_medium: "cpc", utm_campaign: "Facebook · Feirão de imóveis" },
  { source: "google_ads", utm_source: "google", utm_medium: "cpc", utm_campaign: "Google · Apartamento em Campinas" },
  { source: "whatsapp_ads", utm_source: "whatsapp", utm_medium: "ctwa", utm_campaign: "Clique para WhatsApp · Visita ao decorado" },
  { source: "portal_zap", utm_source: "zap", utm_medium: "portal", utm_campaign: "Portal ZAP Imóveis" },
  { source: "indicacao", utm_source: null, utm_medium: null, utm_campaign: null },
] as const;

const LEADS_EXTRAS = [
  ["Ricardo", "Moraes"], ["Bianca", "Duarte"], ["Paulo", "Henrique"], ["Larissa", "Prado"],
  ["Diego", "Santana"], ["Vanessa", "Rocha"], ["Bruno", "Azevedo"], ["Tatiane", "Melo"],
  ["Marcelo", "Freitas"], ["Gabriela", "Moura"], ["Rodrigo", "Pinto"], ["Isabela", "Campos"],
] as const;

export function camposDeOrigem(i: number) {
  const o = ORIGENS[i % ORIGENS.length];
  const extras: Record<string, string> = {};
  if (o.utm_source) extras.utm_source = o.utm_source;
  if (o.utm_medium) extras.utm_medium = o.utm_medium;
  if (o.utm_campaign) extras.utm_campaign = o.utm_campaign;
  return { source: o.source, custom_fields: extras };
}

async function semearLeadsDeCampanha(admin: Admin, r: ReferenciasDemo): Promise<string[]> {
  return inserir(admin, "contacts", LEADS_EXTRAS.map(([first, last], i) => {
    const origem = camposDeOrigem(i);
    return {
      org_id: r.orgId, is_demo: true, first_name: first, last_name: last, status: "lead",
      email: `${first}.${last}`.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "") + "@exemplo.com.br",
      whatsapp_phone: `+55 19 9${String(70000000 + i * 911).padStart(8, "0")}`,
      lead_score: 15 + ((i * 11) % 70), owner_id: i % 3 === 0 ? null : r.userId,
      source: origem.source, custom_fields: origem.custom_fields,
      created_at: dias(-((i * 4) % 55) - 1),
    };
  }), "leads de campanha");
}

// ---- Etiquetas e grupos ---------------------------------------------------------

async function semearEtiquetasEGrupos(admin: Admin, r: ReferenciasDemo, leads: string[]) {
  const TAGS = [
    { name: "Lead quente (demo)", color: "#0A1F3B" },
    { name: "Crédito aprovado (demo)", color: "#2A4A7A" },
    { name: "Usa FGTS (demo)", color: "#475467" },
    { name: "Retomar em 30 dias (demo)", color: "#98A2B3" },
  ];
  const tagIds = await inserir(admin, "tags", TAGS.map((t) => ({ org_id: r.orgId, is_demo: true, ...t })), "etiquetas");
  const ligacoes = [
    [0, 0], [0, 8], [0, 11], [1, 2], [1, 10], [1, 13], [2, 4], [3, 3], [3, 14],
  ].map(([t, c]) => ({ tag_id: tagIds[t], contact_id: r.contactIds[c] })).filter((l) => l.tag_id && l.contact_id);
  leads.slice(0, 4).forEach((id) => ligacoes.push({ tag_id: tagIds[0], contact_id: id }));
  const { error } = await admin.from("contact_tags").insert(ligacoes);
  if (error) throw new Error(`Falha ao etiquetar contatos: ${error.message}`);

  const grupoIds = await inserir(admin, "contact_groups", [
    { org_id: r.orgId, is_demo: true, name: "Compradores (demo)", type: "fixed", created_by: r.userId },
    { org_id: r.orgId, is_demo: true, name: "Leads de anúncio (demo)", type: "fixed", created_by: r.userId },
  ], "grupos");
  const membros = [
    ...[0, 2, 6, 10, 13].map((c) => ({ group_id: grupoIds[0], contact_id: r.contactIds[c] })),
    ...leads.map((id) => ({ group_id: grupoIds[1], contact_id: id })),
  ].filter((m) => m.contact_id);
  const { error: errMembros } = await admin.from("contact_group_members").insert(membros);
  if (errMembros) throw new Error(`Falha ao montar grupos: ${errMembros.message}`);
  return { etiquetas: tagIds.length, grupos: grupoIds.length };
}

// ---- Agenda -----------------------------------------------------------------------

async function semearAgenda(admin: Admin, r: ReferenciasDemo) {
  const hora = (offsetDias: number, h: number) => {
    const d = new Date(Date.now() + offsetDias * 86_400_000);
    d.setUTCHours(h + 3, 0, 0, 0); // h em Brasília
    return d;
  };
  const REUNIOES = [
    { dia: -3, h: 10, status: "completed", title: "Visita ao decorado do Bosque Azul", contact: 0, deal: 0, source: "ia" },
    { dia: -1, h: 15, status: "no_show", title: "Simulação de financiamento", contact: 4, deal: 2, source: "manual" },
    { dia: 1, h: 9, status: "confirmed", title: "Visita ao Parque das Águas", contact: 8, deal: 4, source: "ia" },
    { dia: 2, h: 14, status: "scheduled", title: "Assinatura da proposta", contact: 11, deal: 6, source: "manual" },
    { dia: 5, h: 11, status: "scheduled", title: "Vistoria de entrega das chaves", contact: 2, deal: 1, source: "calcom" },
  ];
  const ids = await inserir(admin, "appointments", REUNIOES.map((m) => {
    const inicio = hora(m.dia, m.h);
    const futura = m.dia > 0;
    return {
      org_id: r.orgId, is_demo: true, title: m.title, status: m.status, source: m.source,
      contact_id: r.contactIds[m.contact] ?? null, deal_id: r.dealIds[m.deal] ?? null,
      owner_id: r.userId, created_by: r.userId,
      starts_at: inicio.toISOString(), ends_at: new Date(inicio.getTime() + 45 * 60_000).toISOString(),
      timezone: "America/Sao_Paulo", location: "Decorado · Av. Brasil, 900, Campinas",
      calendar_sync_status: "none",
      // Futura já com lembrete dado e passada já resolvida: a rotina da agenda
      // também ignora demonstração, isto é só a segunda trava.
      reminder_sent_at: futura ? dias(-0.2) : null,
      confirmed_at: m.status === "confirmed" ? dias(-0.5) : null,
      no_show_marked_at: m.status === "no_show" ? dias(-0.9) : null,
      metadata: { demonstracao: true },
    };
  }), "reuniões");
  return ids.length;
}

// ---- Conhecimento da IA e perfis por origem -------------------------------------

async function semearConhecimento(admin: Admin, r: ReferenciasDemo) {
  // Conhecimento de exemplo: aparece nas telas, mas a IA que atende clientes
  // reais não usa (busca e prompt filtram is_demo).
  const FATOS = [
    { title: "Entrega do Bosque Azul", category: "empreendimentos", question: "Quando o Bosque Azul fica pronto?", fact: "A previsão de entrega do Residencial Bosque Azul é junho de 2028.", always_include: false },
    { title: "Condomínio do Parque das Águas", category: "empreendimentos", question: "Quanto é o condomínio?", fact: "A taxa estimada é de R$ 480 por mês, com piscina, academia e salão de festas.", always_include: false },
    { title: "Taxas de cartório", category: "financiamento", question: "Quanto custam ITBI e registro?", fact: "ITBI e registro ficam em torno de 4% do valor do imóvel e podem entrar no planejamento da entrada.", always_include: false },
    { title: "Análise de crédito", category: "financiamento", question: "Quanto tempo leva a aprovação?", fact: "A análise do banco leva em média 5 dias úteis depois que os documentos chegam completos.", always_include: false },
    { title: "Plantão de vendas", category: "atendimento", question: "Onde fica o decorado?", fact: "Decorado na Av. Brasil, 900, em Campinas, aberto todos os dias das 9h às 18h.", always_include: false },
  ];
  const fatos = await inserir(admin, "knowledge_facts", FATOS.map((f) => ({
    org_id: r.orgId, is_demo: true, status: "confirmed", is_active: true, source: "demonstração",
    confirmed_by: r.userId, confirmed_at: dias(-5), ...f,
  })), "fatos");
  const faqs = await inserir(admin, "ai_knowledge_faqs", [
    { question: "Aceitam permuta?", answer: "Avaliamos o seu imóvel como parte do pagamento, depois de uma vistoria." },
    { question: "Tem vaga de garagem?", answer: "Todas as unidades têm ao menos uma vaga coberta." },
    { question: "O banco financia 100%?", answer: "Não. O banco financia até 80%; o restante entra com FGTS e entrada parcelada durante a obra." },
  ].map((q, i) => ({ org_id: r.orgId, is_demo: true, order: i, ...q })), "FAQs");
  const objecoes = await inserir(admin, "ai_knowledge_objections", [
    { objection: "Prefiro imóvel pronto", response: "Temos a Vila Verde pronta para morar. Na planta você paga menos e parcela a entrada. Quer comparar os dois?" },
    { objection: "Meu nome está com restrição", response: "Dá para resolver antes da análise. Posso te apresentar a nossa assessoria de financiamento?" },
    { objection: "Vou pesquisar mais", response: "Claro. Te mando a comparação dos três empreendimentos com preço e parcela para você decidir com calma?" },
  ].map((o, i) => ({ org_id: r.orgId, is_demo: true, order: i, ...o })), "objeções");
  const duvidas = await inserir(admin, "unanswered_questions", [
    { question: "Aceitam financiamento pelo Banco do Brasil?", context: "Perguntado no WhatsApp por um lead do anúncio do Instagram.", contact: 12 },
    { question: "O apartamento aceita pet de grande porte?", context: "Lead do portal perguntou sobre o regimento do condomínio.", contact: 5 },
  ].map((d) => ({
    org_id: r.orgId, is_demo: true, status: "open", kind: "question", question: d.question, context: d.context,
    contact_id: r.contactIds[d.contact] ?? null,
  })), "dúvidas da IA");

  // Perfil por origem: único por empresa e origem; não sobrescreve o real.
  const { data: perfisReais } = await admin.from("ai_source_profiles").select("source").eq("org_id", r.orgId);
  const jaTem = new Set((perfisReais ?? []).map((p) => p.source as string));
  // Origens diferentes das usadas na gravação (Instagram), para não colidir
  // com o perfil que a pessoa cria na hora (origem é única por empresa).
  const perfis = await inserir(admin, "ai_source_profiles", [
    { source: "facebook_ads", label: "Feirão no Facebook", instruction: "Lead veio do anúncio do feirão: confirme o interesse no Bosque Azul e ofereça visita no fim de semana." },
    { source: "portal_zap", label: "Portal ZAP Imóveis", instruction: "Lead já viu fotos e planta no portal: pergunte a renda, faça a simulação e ofereça visita ao decorado." },
  ].filter((p) => !jaTem.has(p.source)).map((p) => ({
    org_id: r.orgId, is_demo: true, is_active: true, funnel_mode: "inherit", ...p,
  })), "perfis por origem");
  return { fatos: fatos.length, faqs: faqs.length, objecoes: objecoes.length, duvidas: duvidas.length, perfis: perfis.length };
}

// ---- Formulário, e-mail e WhatsApp -------------------------------------------------

async function semearCaptacaoEMarketing(admin: Admin, r: ReferenciasDemo) {
  const formularios = await inserir(admin, "capture_forms", [{
    org_id: r.orgId, is_demo: true, is_active: false, name: "Quero visitar o decorado (demo)",
    slug: `demo-decorado-${r.orgId.slice(0, 8)}`, source_default: "capture_form",
    fields: [
      { key: "nome", label: "Nome", type: "text", required: true },
      { key: "whatsapp", label: "WhatsApp", type: "phone", required: true },
      { key: "renda", label: "Renda familiar", type: "text", required: false },
    ],
    success_message: "Recebemos seu pedido. Um corretor fala com você em instantes no WhatsApp para marcar a visita.",
    submissions_count: 12, last_submission_at: dias(-1),
  }], "formulário");

  const modelos = await inserir(admin, "email_templates", [
    { name: "Boas-vindas ao comprador (demo)", subject: "Bem-vindo, {{primeiro_nome}}!", body_html: "<p>Olá {{primeiro_nome}}, obrigado pelo interesse. Separei os empreendimentos que cabem no que você procura.</p>" },
    { name: "Simulação de financiamento (demo)", subject: "Sua simulação, {{primeiro_nome}}", body_html: "<p>{{primeiro_nome}}, segue a simulação com o seu FGTS na entrada. Ela vale por 15 dias.</p>" },
    { name: "Retomada da busca (demo)", subject: "Ainda procurando apartamento, {{primeiro_nome}}?", body_html: "<p>Chegaram unidades novas com entrada parcelada. Quer que eu te mande as opções?</p>" },
  ].map((m) => ({ org_id: r.orgId, is_demo: true, created_by: r.userId, variables: ["primeiro_nome"], ...m })), "modelos de e-mail");
  const [sequencia] = await inserir(admin, "email_sequences", [
    { org_id: r.orgId, is_demo: true, name: "Nutrição de compradores (demo)", is_active: false },
  ], "sequência de e-mail");
  await inserir(admin, "email_sequence_steps", modelos.map((templateId, i) => ({
    org_id: r.orgId, is_demo: true, sequence_id: sequencia, template_id: templateId, delay_days: [0, 3, 10][i], order: i + 1,
  })), "passos da sequência");

  const [campanha] = await inserir(admin, "campaigns", [
    {
      org_id: r.orgId, is_demo: true, name: "Feirão de outubro (demo)", status: "completed",
      channel: "whatsapp", provider: "meta_official", template_name: "feirao_outubro", template_language: "pt_BR",
      message_template: "Oi {{1}}! Neste fim de semana o Bosque Azul tem entrada parcelada durante a obra. Quer agendar sua visita?",
      audience_type: "group", started_at: dias(-6), completed_at: dias(-6), total_recipients: 8, sent_count: 8,
      created_by: r.userId,
    },
    {
      org_id: r.orgId, is_demo: true, name: "Lançamento Parque das Águas (demo)", status: "draft",
      channel: "whatsapp", provider: "meta_official", template_name: "lancamento_parque_aguas", template_language: "pt_BR",
      message_template: "{{1}}, o Parque das Águas abre as vendas no sábado. Quer receber a tabela antes de todo mundo?",
      audience_type: "tag", total_recipients: 0, sent_count: 0, created_by: r.userId,
    },
  ], "campanhas");
  const destinatarios = r.contactIds.slice(0, 8).map((contactId, i) => ({
    org_id: r.orgId, is_demo: true, campaign_id: campanha, contact_id: contactId,
    phone_number: `5511${String(90000000 + i * 271).padStart(8, "0")}`, status: "sent", sent_at: dias(-6),
  }));
  const { error: errDest } = await admin.from("campaign_recipients").insert(destinatarios);
  if (errDest) throw new Error(`Falha ao inserir destinatários: ${errDest.message}`);

  await inserir(admin, "whatsapp_template_drafts", [{
    org_id: r.orgId, is_demo: true, name: "demo_confirmacao_visita", category: "UTILITY", language: "pt_BR",
    body_text: "Oi {{1}}, confirmando sua visita ao decorado {{2}}. Responda 1 para confirmar.",
    example_params: ["Mariana", "sábado às 10h"], status: "submitted", submitted_at: dias(-2),
  }], "modelo de WhatsApp");
  return { formularios: formularios.length, modelos_email: modelos.length, campanhas: 2, destinatarios: destinatarios.length };
}

// ---- Voz -------------------------------------------------------------------------

async function semearVoz(admin: Admin, r: ReferenciasDemo) {
  const [campanha] = await inserir(admin, "voice_campaigns", [{
    org_id: r.orgId, is_demo: true, name: "Confirmação de visitas (demo)", purpose: "reminder", status: "completed",
    instruction: "Confirme a visita ao decorado de amanhã e ofereça remarcar se não puder.", max_concurrent: 2,
    total: 3, placed: 3, completed: 2, failed: 1, created_by: r.userId,
  }], "campanha de voz");
  const LIGACOES = [
    { contact: 0, deal: 0, direction: "outbound", status: "completed", purpose: "sales", dur: 312, summary: "Mariana confirmou renda de R$ 9 mil e FGTS de R$ 25 mil; pediu a simulação do 2 dormitórios." },
    { contact: 8, deal: 4, direction: "outbound", status: "completed", purpose: "reminder", dur: 95, summary: "Natália confirmou a visita ao Parque das Águas amanhã às 9h.", campaign: true },
    { contact: 11, deal: 6, direction: "outbound", status: "no_answer", purpose: "reminder", dur: 0, summary: null, campaign: true },
    { contact: 2, deal: 1, direction: "inbound", status: "completed", purpose: "inbound", dur: 184, summary: "Beatriz ligou para saber a data da vistoria; a IA explicou o passo a passo da entrega das chaves." },
  ];
  const ids = await inserir(admin, "calls", LIGACOES.map((l, i) => ({
    org_id: r.orgId, is_demo: true, direction: l.direction, status: l.status, purpose: l.purpose,
    contact_id: r.contactIds[l.contact] ?? null, deal_id: r.dealIds[l.deal] ?? null,
    campaign_id: l.campaign ? campanha : null, created_by: r.userId,
    from_number: "+55 11 4000-0000", to_number: `+55 11 9${String(80000000 + l.contact * 137).padStart(8, "0")}`,
    started_at: dias(-i - 1), ended_at: dias(-i - 1 + l.dur / 86_400), duration_seconds: l.dur,
    summary: l.summary, metadata: { demonstracao: true },
  })), "ligações");
  return { ligacoes: ids.length };
}

// ---- Pontuação, metas, notificações, automações e reunião ------------------------

async function semearRestante(admin: Admin, r: ReferenciasDemo) {
  const { count: regrasReais } = await admin.from("lead_scoring_rules").select("id", { count: "exact", head: true }).eq("org_id", r.orgId);
  let regras = 0;
  if (!regrasReais) {
    regras = (await inserir(admin, "lead_scoring_rules", [
      { event_type: "message_received", label: "Respondeu no WhatsApp", points: 10, channel: "whatsapp" },
      { event_type: "email_opened", label: "Abriu e-mail", points: 5, channel: null },
      { event_type: "form_submitted", label: "Preencheu formulário", points: 20, channel: null },
      { event_type: "ai_qualified", label: "IA qualificou", points: 25, channel: null },
    ].map((x) => ({ org_id: r.orgId, is_demo: true, is_active: true, ...x })), "regras de pontuação")).length;
  }

  const agora = new Date();
  const metas = await inserir(admin, "sales_goals", [
    { goal_type: "contacts", target_value: 120, name: "Novos leads do mês" },
    { goal_type: "conversion_rate", target_value: 15, name: "Taxa de ganho" },
    { goal_type: "revenue", target_value: 600000, name: "Meu VGV do mês", assign_type: "individual", user_id: r.userId },
  ].map((g) => ({
    org_id: r.orgId, is_demo: true, current_value: 0, period_month: agora.getUTCMonth() + 1,
    period_year: agora.getUTCFullYear(), assign_type: "team", user_id: null, team_id: null, ...g,
  })), "metas extras");

  const notificacoes = await inserir(admin, "notifications", [
    { type: "novo_lead", title: "Novo lead: Mariana Costa", body: "Veio do anúncio do Bosque Azul no Instagram.", entity_type: "contact", entity_id: r.contactIds[0], is_read: false },
    { type: "reuniao_agendada", title: "Reunião agendada: Visita ao Parque das Águas", body: "Marcada pela IA para amanhã às 9h.", entity_type: "deal", entity_id: r.dealIds[4], is_read: false },
    { type: "ia_acionou_humano", title: "Atendimento humano solicitado", body: "A IA transferiu a conversa com Natália para você.", entity_type: "deal", entity_id: r.dealIds[4], is_read: false },
    { type: "deal_ganho", title: "Negócio ganho: Parque das Águas 3 dorm · Beatriz Souza", body: null, entity_type: "deal", entity_id: r.dealIds[1], is_read: true },
    { type: "tarefa_atribuida", title: "Tarefa atribuída: Enviar contrato de compra e venda", body: null, entity_type: "deal", entity_id: r.dealIds[1], is_read: true },
  ].map((n, i) => ({ org_id: r.orgId, is_demo: true, user_id: r.userId, created_at: dias(-i * 0.3), ...n })), "notificações");

  const logs = await inserir(admin, "automation_logs", r.automationIds.flatMap((automationId, i) => [
    { automation_id: automationId, status: "success", ran_at: dias(-i - 1), trigger_data: { demonstracao: true }, result: { acao: "executada" } },
    { automation_id: automationId, status: "success", ran_at: dias(-i - 3), trigger_data: { demonstracao: true }, result: { acao: "executada" } },
  ]).map((l) => ({ org_id: r.orgId, is_demo: true, ...l })), "histórico de automações");

  const [sala] = await inserir(admin, "meeting_rooms", [{
    org_id: r.orgId, is_demo: true, host_user_id: r.userId, title: "Atendimento online · Mariana Costa",
    livekit_room_name: `demo-${crypto.randomUUID()}`, status: "ended", recording_enabled: false,
    deal_id: r.dealIds[0] ?? null, contact_id: r.contactIds[0] ?? null,
    started_at: dias(-3), ended_at: dias(-3 + 40 / 1440), wrapup_at: dias(-3 + 45 / 1440),
    ata: {
      resumo: "Mariana quer sair do aluguel com um 2 dormitórios perto do hospital e vai usar o FGTS na entrada.",
      decisoes: ["Seguir com o Bosque Azul 2 dormitórios", "Simular com 30% de entrada"],
      objecoes: ["Medo de a parcela apertar o orçamento"],
      proximos_passos: ["Enviar a simulação até amanhã", "Agendar visita ao decorado no sábado"],
      itens: [
        { responsavel: "Corretor", tarefa: "Enviar a simulação de financiamento", prazo: dataSo(1) },
        { responsavel: "Mariana", tarefa: "Mandar comprovantes de renda", prazo: dataSo(3) },
      ],
    },
  }], "reunião");
  const falas = [
    ["Corretor", "Mariana, hoje quanto você paga de aluguel?"],
    ["Mariana Costa", "R$ 2.200. Queria pagar isso numa parcela de algo que seja meu."],
    ["Corretor", "Com o seu FGTS na entrada, o 2 dormitórios do Bosque Azul fica perto disso. Te mando a simulação hoje."],
    ["Mariana Costa", "Ótimo. E dá para visitar o decorado no sábado?"],
  ];
  await inserir(admin, "meeting_transcripts", falas.map(([nome, texto], i) => ({
    org_id: r.orgId, is_demo: true, meeting_room_id: sala, participant_name: nome, text: texto,
    is_final: true, ts: dias(-3 + (i * 2) / 1440),
  })), "transcrição");

  return { regras, metas: metas.length, notificacoes: notificacoes.length, logs: logs.length, reunioes_gravadas: 1 };
}

/** Tudo além do núcleo. Os canais saem antes (as conversas apontam para eles). */
export async function semearPlataforma(admin: Admin, r: ReferenciasDemo) {
  const leads = await semearLeadsDeCampanha(admin, r);
  const etiquetas = await semearEtiquetasEGrupos(admin, r, leads);
  const agenda = await semearAgenda(admin, r);
  const conhecimento = await semearConhecimento(admin, r);
  const marketing = await semearCaptacaoEMarketing(admin, r);
  const voz = await semearVoz(admin, r);
  const restante = await semearRestante(admin, r);
  return { canais: CANAIS_DEMO.length, leads_de_campanha: leads.length, ...etiquetas, reunioes: agenda, ...conhecimento, ...marketing, ...voz, ...restante };
}

/**
 * Ordem da limpeza do que está aqui: filhos antes dos pais. Roda ANTES da
 * limpeza do núcleo (ligações e reuniões apontam para atividades e negócios),
 * exceto os canais, que saem DEPOIS das conversas (ver TABELAS_DEPOIS_DO_NUCLEO).
 */
export const TABELAS_ANTES_DO_NUCLEO = [
  "meeting_transcripts", "meeting_rooms", "notifications", "automation_logs",
  "campaign_recipients", "campaigns", "whatsapp_template_drafts", "calls", "voice_campaigns",
  "appointments", "lead_scoring_rules", "email_sequence_steps", "email_sequences", "email_templates",
  "capture_forms", "ai_source_profiles", "unanswered_questions", "ai_knowledge_objections",
  "ai_knowledge_faqs", "knowledge_facts", "contact_groups", "tags",
] as const;

export const TABELAS_DEPOIS_DO_NUCLEO = ["channel_accounts"] as const;

