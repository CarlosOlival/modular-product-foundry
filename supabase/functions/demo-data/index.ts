// Semeia e limpa dados de demonstração de um org.
//
// Recebe { action: "seed" | "clear" }. Autentica o usuário pelo JWT do header
// Authorization e resolve o org_id pelo profile — o org_id NUNCA vem do body,
// sempre do usuário autenticado. Escreve com o service-role client, mas todo
// insert/delete é escopado ao org_id resolvido.
//
// Marcação: todas as linhas criadas recebem is_demo = true. O "clear" apaga só
// essas linhas (org_id + is_demo), na ordem correta de dependência.
//
// Não existe tabela `tasks` neste schema: tarefas são `activities` com
// type = 'task'. Por isso "atividades e tarefas" vivem em `activities`.
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { usuarioAprovado } from "../_shared/usuario.ts";
import {
  gerarAudioDaResposta, resolverChaveElevenLabs, salvarAudioNoBucket,
} from "../_shared/audio.ts";
import {
  camposDeOrigem, semearCanais, semearPlataforma, TABELAS_ANTES_DO_NUCLEO, TABELAS_DEPOIS_DO_NUCLEO,
} from "./completa.ts";

/** Voz padrão do ElevenLabs (Sarah) para o áudio da conversa demo. */
const VOZ_DEMO = "EXAVITQu4vr4xnSDxMaL";
/** Transcrição fictícia do áudio inbound da demo. */
const TRANSCRICAO_DEMO =
  "Oi, tudo bem? Vi a simulação que vocês mandaram e gostei bastante. Só queria entender se dá para usar o FGTS na entrada antes de fechar.";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// `ReturnType<typeof createClient>` resolve os genéricos como `never` e recusa o
// cliente real (`SupabaseClient<any, "public", any>`) no `deno check`. Tipar pela
// instância evita isso.
type Admin = SupabaseClient;

// ---- Dados fictícios (pt-BR) -------------------------------------------------

const COMPANIES = [
  // Empresas onde os compradores trabalham (convênios) e parceiros da imobiliária.
  { name: "Construtora Alicerce", domain: "alicerce.com.br", industry: "Construção", size: "201-500", website: "https://alicerce.com.br" },
  { name: "Crédito Fácil Correspondente", domain: "creditofacil.com.br", industry: "Financeiro", size: "11-50", website: "https://creditofacil.com.br" },
  { name: "Hospital Santa Clara", domain: "hsantaclara.com.br", industry: "Saúde", size: "501-1000", website: "https://hsantaclara.com.br" },
  { name: "Metalúrgica Forte Aço", domain: "forteaco.com.br", industry: "Indústria", size: "201-500", website: "https://forteaco.com.br" },
  { name: "Escola Saber Mais", domain: "sabermais.edu.br", industry: "Educação", size: "51-200", website: "https://sabermais.edu.br" },
  { name: "Tecnova Sistemas", domain: "tecnova.com.br", industry: "Software", size: "51-200", website: "https://tecnova.com.br" },
  { name: "Rede Mercadão", domain: "redemercadao.com.br", industry: "Varejo", size: "201-500", website: "https://redemercadao.com.br" },
  { name: "Laboratório Vitalab", domain: "vitalab.com.br", industry: "Saúde", size: "51-200", website: "https://vitalab.com.br" },
];

// Compradores. company: índice em COMPANIES de onde a pessoa trabalha.
const CONTACTS = [
  { first_name: "Mariana", last_name: "Costa", title: "Enfermeira", status: "customer", company: 2 },
  { first_name: "Rodrigo", last_name: "Almeida", title: "Engenheiro civil", status: "prospect", company: 0 },
  { first_name: "Beatriz", last_name: "Souza", title: "Professora", status: "customer", company: 4 },
  { first_name: "Otávio", last_name: "Fernandes", title: "Analista de sistemas", status: "lead", company: 5 },
  { first_name: "Débora", last_name: "Rodrigues", title: "Gerente de loja", status: "prospect", company: 6 },
  { first_name: "Henrique", last_name: "Martins", title: "Supervisor de produção", status: "lead", company: 3 },
  { first_name: "Patrícia", last_name: "Gomes", title: "Biomédica", status: "customer", company: 7 },
  { first_name: "Eduardo", last_name: "Barbosa", title: "Médico", status: "prospect", company: 2 },
  { first_name: "Natália", last_name: "Lima", title: "Arquiteta", status: "lead", company: 0 },
  { first_name: "Gustavo", last_name: "Ribeiro", title: "Técnico em segurança", status: "prospect", company: 3 },
  { first_name: "Simone", last_name: "Carvalho", title: "Coordenadora pedagógica", status: "customer", company: 4 },
  { first_name: "Fábio", last_name: "Pereira", title: "Desenvolvedor", status: "prospect", company: 5 },
  { first_name: "Renata", last_name: "Nunes", title: "Analista financeira", status: "lead", company: 1 },
  { first_name: "Leonardo", last_name: "Cardoso", title: "Gerente comercial", status: "customer", company: 6 },
  { first_name: "Cristiane", last_name: "Moura", title: "Fisioterapeuta", status: "lead", company: 7 },
];

// Empreendimentos de exemplo. Nomes diferentes dos usados na gravação, para
// não duplicar o que a pessoa cadastra na hora.
const PRODUCTS = [
  { name: "Residencial Bosque Azul · 2 dormitórios", description: "48 m², 1 vaga, entrega em junho de 2028.", price: 265000 },
  { name: "Residencial Bosque Azul · 3 dormitórios", description: "63 m², suíte e 1 vaga, entrega em junho de 2028.", price: 335000 },
  { name: "Parque das Águas · 3 dormitórios", description: "76 m², suíte, 2 vagas e lazer completo.", price: 410000 },
  { name: "Vila Verde · casa em condomínio", description: "3 suítes, quintal e 2 vagas, pronta para morar.", price: 590000 },
  { name: "Assessoria de financiamento", description: "Análise de crédito e acompanhamento até a assinatura no banco.", price: 1200 },
];

// deals: contato, empresa e empreendimento por índice; o valor é o do empreendimento.
const DEALS = [
  { title: "Bosque Azul 2 dorm · Mariana Costa", product: 0, contact: 0, company: 2, status: "open" },
  { title: "Parque das Águas 3 dorm · Beatriz Souza", product: 2, contact: 2, company: 4, status: "won" },
  { title: "Bosque Azul 3 dorm · Débora Rodrigues", product: 1, contact: 4, company: 6, status: "open" },
  { title: "Vila Verde · Patrícia Gomes", product: 3, contact: 6, company: 7, status: "open" },
  { title: "Parque das Águas 3 dorm · Natália Lima", product: 2, contact: 8, company: 0, status: "open" },
  { title: "Bosque Azul 2 dorm · Simone Carvalho", product: 0, contact: 10, company: 4, status: "won" },
  { title: "Vila Verde · Fábio Pereira", product: 3, contact: 11, company: 5, status: "open" },
  { title: "Bosque Azul 3 dorm · Leonardo Cardoso", product: 1, contact: 13, company: 6, status: "open" },
  { title: "Parque das Águas 3 dorm · Rodrigo Almeida", product: 2, contact: 1, company: 0, status: "open" },
  { title: "Bosque Azul 2 dorm · Otávio Fernandes", product: 0, contact: 3, company: 5, status: "lost" },
].map((d) => ({ ...d, value: PRODUCTS[d.product].price }));

const FIRST_NAMES_FOR_EMAIL = (first: string, last: string) =>
  `${first}.${last}`.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const PHONE = (i: number) => `+55 11 9${String(80000000 + i * 137).padStart(8, "0")}`;

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString();
}

// ---- Seed --------------------------------------------------------------------

/** "O que a IA sabe" dos primeiros contatos: a ficha não abre vazia na demonstração. */
function memoriaDemo(i: number) {
  const MEMORIAS: Record<string, string>[] = [
    { company: "Hospital Santa Clara", role: "Enfermeira", primary_pain: "Paga R$ 2.200 de aluguel e quer parar", desired_outcome: "Sair do aluguel com um 2 dormitórios perto do trabalho", budget: "Renda familiar de R$ 9 mil e R$ 25 mil de FGTS", decision_timeline: "Até março" },
    { company: "Construtora Alicerce", role: "Engenheiro civil", primary_pain: "Família cresceu e o apartamento ficou pequeno", offering_interest: "Parque das Águas 3 dormitórios", urgency: "Média" },
    { company: "Escola Saber Mais", role: "Professora", desired_outcome: "Apartamento com lazer para os filhos", decision_timeline: "Já assinou" },
    { company: "Tecnova Sistemas", role: "Analista de sistemas", primary_pain: "Não sabe quanto consegue financiar", budget: "Renda de R$ 7 mil, sem FGTS", urgency: "Alta" },
  ];
  const campos = MEMORIAS[i];
  if (!campos) return null;
  const lead_state = Object.fromEntries(Object.entries(campos).map(([k, v]) => [k, { value: v, status: "inferred", source: "ia", updated_at: daysFromNow(-1) }]));
  return {
    lead_state,
    sales_intelligence: {
      interests: ["Financiamento com FGTS", "Visita ao decorado"],
      pains: campos.primary_pain ? [campos.primary_pain] : [],
      objections: [],
      score: 60 + i * 5,
      summary: `${campos.role}, avaliando a compra de um apartamento.`,
    },
    interaction_summary: { analyses: 2, inbound_messages: 6, last_analyzed_at: daysFromNow(-1), qualified_at: daysFromNow(-2) },
  };
}

async function seed(admin: Admin, orgId: string, userId: string) {
  // Idempotência: se já há contatos de demo neste org, não duplica.
  const { data: existing } = await admin
    .from("contacts")
    .select("id")
    .eq("org_id", orgId)
    .eq("is_demo", true)
    .limit(1);
  if (existing && existing.length > 0) {
    return { skipped: true as const };
  }

  // Pipeline e stages do org (default primeiro). Deals precisam de um stage.
  const { data: pipeline } = await admin
    .from("pipelines")
    .select("id")
    .eq("org_id", orgId)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  let stageIds: string[] = [];
  if (pipeline?.id) {
    const { data: stages } = await admin
      .from("pipeline_stages")
      .select("id")
      .eq("org_id", orgId)
      .eq("pipeline_id", pipeline.id)
      .order("order", { ascending: true });
    stageIds = (stages ?? []).map((s) => s.id as string);
  }

  // Companies
  const { data: companyRows, error: companyErr } = await admin
    .from("companies")
    .insert(
      COMPANIES.map((c) => ({
        org_id: orgId,
        is_demo: true,
        name: c.name,
        domain: c.domain,
        industry: c.industry,
        size: c.size,
        website: c.website,
      })),
    )
    .select("id");
  if (companyErr) throw new Error(`Falha ao inserir empresas: ${companyErr.message}`);
  const companyIds = (companyRows ?? []).map((r) => r.id as string);

  // Contacts
  const { data: contactRows, error: contactErr } = await admin
    .from("contacts")
    .insert(
      CONTACTS.map((c, i) => ({
        org_id: orgId,
        is_demo: true,
        first_name: c.first_name,
        last_name: c.last_name,
        title: c.title,
        status: c.status,
        email: `${FIRST_NAMES_FOR_EMAIL(c.first_name, c.last_name)}@${COMPANIES[c.company].domain}`,
        phone: PHONE(i),
        whatsapp_phone: PHONE(i),
        company_id: companyIds[c.company] ?? null,
        lead_score: 10 + ((i * 7) % 80),
        // Origem e campanha variadas: o Dashboard mostra "Leads por anúncio ou campanha".
        ...camposDeOrigem(i),
        owner_id: i % 4 === 3 ? null : userId,
        // Coluna NOT NULL: sem memória, objeto vazio (null explícito quebra o insert).
        client_memory: memoriaDemo(i) ?? {},
        created_at: daysFromNow(-((i * 3) % 50) - 2),
      })),
    )
    .select("id");
  if (contactErr) throw new Error(`Falha ao inserir contatos: ${contactErr.message}`);
  const contactIds = (contactRows ?? []).map((r) => r.id as string);

  // Products
  const { data: productRows, error: productErr } = await admin.from("products").insert(
    PRODUCTS.map((p) => ({
      org_id: orgId,
      is_demo: true,
      name: p.name,
      description: p.description,
      price: p.price,
      is_active: true,
    })),
  ).select("id");
  if (productErr) throw new Error(`Falha ao inserir produtos: ${productErr.message}`);
  const productIds = (productRows ?? []).map((r) => r.id as string);

  // Motivo de perda: usa os da própria empresa (o funil real já tem os dela).
  const { data: motivos } = await admin.from("loss_reasons").select("id").eq("org_id", orgId).order("order").limit(1);
  const motivoDePerda = (motivos?.[0]?.id as string | undefined) ?? null;

  // Deals — distribuídos pelos stages disponíveis.
  const { data: dealRows, error: dealErr } = await admin
    .from("deals")
    .insert(
      DEALS.map((d, i) => ({
        org_id: orgId,
        is_demo: true,
        title: d.title,
        value: d.value,
        status: d.status,
        stage_id: stageIds.length > 0 ? stageIds[i % stageIds.length] : null,
        contact_id: contactIds[d.contact] ?? null,
        company_id: companyIds[d.company] ?? null,
        probability: d.status === "won" ? 100 : d.status === "lost" ? 0 : 20 + ((i * 13) % 60),
        close_date: daysFromNow(7 + i * 3).slice(0, 10),
        owner_id: i % 4 === 3 ? null : userId,
        created_at: daysFromNow(-20 - i * 4),
        // Fechados espalhados nos últimos 60 dias: a receita aparece por período.
        closed_at: d.status === "open" ? null : daysFromNow(-3 - i * 6),
        loss_reason_id: d.status === "lost" ? motivoDePerda : null,
        qualification: i % 2 === 0
          ? { budget: "Aprovado até R$ 30 mil", authority: "Fala com a diretoria", need: "Atender o WhatsApp sem perder lead", timeline: "Decide em 30 dias" }
          : {},
      })),
    )
    .select("id");
  if (dealErr) throw new Error(`Falha ao inserir negócios: ${dealErr.message}`);
  const dealIds = (dealRows ?? []).map((r) => r.id as string);

  // Produtos dentro dos negócios (ficha do negócio e proposta).
  const itens = dealIds.map((dealId, i) => {
    const indice = DEALS[i]?.product ?? 0;
    const produto = PRODUCTS[indice];
    const quantidade = 1;
    // total_price é coluna calculada pelo banco (quantity * unit_price).
    return { deal_id: dealId, product_id: productIds[indice], quantity: quantidade, unit_price: produto.price };
  }).filter((x) => x.product_id);
  const { error: dpErr } = await admin.from("deal_products").insert(itens);
  if (dpErr) throw new Error(`Falha ao inserir produtos dos negócios: ${dpErr.message}`);

  // Activities (inclui tarefas: type = 'task').
  const activities = [
    { type: "call", title: "Ligação de qualificação: renda e FGTS", body: "Renda familiar de R$ 9 mil e R$ 25 mil de FGTS. Interesse no 2 dormitórios.", deal: 0, contact: 0, completed: true },
    { type: "meeting", title: "Visita ao decorado do Parque das Águas", body: "Gostou da planta de 76 m²; quer ver a simulação com 30% de entrada.", deal: 4, contact: 8, completed: true },
    { type: "email", title: "Envio da simulação de financiamento", body: "Simulação enviada com parcela estimada de R$ 1.950.", deal: 6, contact: 11, completed: true },
    { type: "note", title: "Aguardando análise de crédito", body: "Documentos enviados ao banco; resposta prevista em 5 dias úteis.", deal: 2, contact: 4, completed: true },
    { type: "task", title: "Enviar contrato de compra e venda", body: "Gerar o contrato e mandar para assinatura digital.", deal: 1, contact: 2, completed: false, due: 2 },
    { type: "task", title: "Cobrar documentos para a análise de crédito", body: "Faltam o comprovante de renda e o de residência.", deal: 6, contact: 11, completed: false, due: 4 },
    { type: "task", title: "Agendar visita ao Bosque Azul", body: "Oferecer sábado de manhã ou domingo à tarde.", deal: 0, contact: 1, completed: false, due: 1 },
  ];
  const { error: activityErr } = await admin.from("activities").insert(
    activities.map((a) => ({
      org_id: orgId,
      is_demo: true,
      type: a.type,
      title: a.title,
      body: a.body,
      deal_id: dealIds[a.deal] ?? null,
      contact_id: contactIds[a.contact] ?? null,
      due_date: a.completed ? null : daysFromNow(a.due ?? 3),
      completed_at: a.completed ? daysFromNow(-2) : null,
    })),
  );
  if (activityErr) throw new Error(`Falha ao inserir atividades: ${activityErr.message}`);

  // Canais de demonstração (dois números de WhatsApp e um Instagram).
  const canais = await semearCanais(admin, orgId);

  // Conversas multicanal ligadas aos canais de demonstração + mensagens.
  const wphone = (i: number) => `5511${String(90000000 + i * 271).padStart(8, "0")}`;
  const CONVERSATIONS = [
    { contact: 0, deal: 0, channel: "whatsapp", status: "ai_active", preview: "Perfeito, me manda a simulação do 2 dormitórios!", unread: 2 },
    { contact: 8, deal: 4, channel: "instagram", status: "human_takeover", preview: "Consigo visitar o decorado sábado às 10h?", unread: 0 },
    { contact: 11, deal: 6, channel: "whatsapp", status: "ai_active", preview: "Posso usar o FGTS na entrada?", unread: 1 },
    { contact: 2, deal: 1, channel: "whatsapp", status: "closed", preview: "Contrato assinado, obrigada por tudo!", unread: 0 },
    { contact: 4, deal: 2, channel: "facebook", status: "ai_active", preview: "Recebi a planta, muito obrigada!", unread: 1 },
  ];
  const { data: convRows, error: convErr } = await admin
    .from("conversations")
    .insert(
      CONVERSATIONS.map((c, i) => {
        const isWa = c.channel === "whatsapp";
        const ct = CONTACTS[c.contact];
        const identifier = isWa ? wphone(i) : `${c.channel.slice(0, 2)}:${900100 + i}`;
        const conta = c.channel === "whatsapp" ? (c.status === "closed" ? canais.posvenda : canais.comercial)
          : c.channel === "instagram" ? canais.instagram : null;
        return {
          org_id: orgId,
          is_demo: true,
          contact_id: contactIds[c.contact] ?? null,
          deal_id: dealIds[c.deal] ?? null,
          phone_number: identifier,
          channel: c.channel,
          channel_contact_id: isWa ? null : identifier,
          channel_contact_name: isWa ? null : `${ct.first_name} ${ct.last_name}`,
          provider: conta || !isWa ? "zernio" : "evolution",
          channel_account_id: conta,
          status: c.status,
          assigned_to: c.status === "ai_active" ? null : userId,
          last_message_at: daysFromNow(-i - 1),
          last_message_preview: c.preview,
          unread_count: c.unread,
          created_at: daysFromNow(-i - 1.2),
          // Primeira resposta já preenchida: o gatilho de SLA só calcula quando
          // está vazio, e o Dashboard mostra o tempo de atendimento.
          first_response_at: daysFromNow(-i - 1.19),
          first_response_minutes: [1, 4, 2, 12, 3][i] ?? 5,
          resolved_at: c.status === "closed" ? daysFromNow(-i - 0.3) : null,
        };
      }),
    )
    .select("id");
  if (convErr) throw new Error(`Falha ao inserir conversas: ${convErr.message}`);
  const convIds = (convRows ?? []).map((r) => r.id as string);

  // Mensagens: par cliente→nós por conversa (a última bate com o preview).
  const messages = convIds.flatMap((convId, i) => [
    {
      org_id: orgId, is_demo: true, conversation_id: convId,
      direction: "inbound", type: "text",
      content: "Olá! Vi o anúncio e queria saber mais sobre o apartamento.",
      is_from_ai: false, is_internal_note: false, status: "received",
      sent_at: daysFromNow(-i - 1),
    },
    {
      org_id: orgId, is_demo: true, conversation_id: convId,
      direction: "outbound", type: "text",
      content: CONVERSATIONS[i].preview,
      is_from_ai: CONVERSATIONS[i].status === "ai_active",
      is_internal_note: false, status: "sent",
      sent_at: daysFromNow(-i - 0.5),
    },
  ]);
  const { error: msgErr } = await admin.from("conversation_messages").insert(messages);
  if (msgErr) throw new Error(`Falha ao inserir mensagens: ${msgErr.message}`);

  // Mensagem de ÁUDIO na primeira conversa: é o único jeito de mostrar o player
  // e a transcrição sem depender de um cliente real mandar um voice note.
  //
  // Sem chave do ElevenLabs o áudio não é gerado, e a mensagem entra SEM
  // media_url — a UI então mostra "Áudio indisponível" com a transcrição ao
  // lado. Preferimos isso a não semear nada: a transcrição é o que a IA
  // realmente consome, e ela continua visível.
  let audioDemo = false;
  if (convIds[0]) {
    const chave = await resolverChaveElevenLabs(admin, orgId);
    let path: string | null = null;
    if (chave) {
      const bytes = await gerarAudioDaResposta(TRANSCRICAO_DEMO, VOZ_DEMO, chave);
      if (bytes) {
        path = await salvarAudioNoBucket(
          admin, orgId, convIds[0], bytes, "demo-inbound.mp3", "audio/mpeg",
        );
      }
    }
    const { error: audioErr } = await admin.from("conversation_messages").insert({
      org_id: orgId, is_demo: true, conversation_id: convIds[0],
      direction: "inbound", type: "audio",
      content: TRANSCRICAO_DEMO,
      media_url: path,
      is_from_ai: false, is_internal_note: false, status: "received",
      sent_at: daysFromNow(-0.4),
    });
    if (audioErr) throw new Error(`Falha ao inserir mensagem de áudio: ${audioErr.message}`);
    audioDemo = true;
  }

  // ---- Módulos recentes ------------------------------------------------------
  // Regra da demo: nada aqui pode DISPARAR nada. Follow-up, automações e NPS
  // entram com is_active = false; quem quiser ver rodando ativa manualmente.

  // Respostas rápidas (atalhos do Inbox).
  const QUICK_REPLIES = [
    { shortcut: "/oi", title: "Saudação", category: "Abertura", message: "Olá! Sou da equipe de vendas. Qual empreendimento chamou sua atenção?" },
    { shortcut: "/simulacao", title: "Pedir dados da simulação", category: "Crédito", message: "Para simular o financiamento, me passa a renda bruta da família e se você tem FGTS." },
    { shortcut: "/documentos", title: "Documentos para análise", category: "Crédito", message: "Para a análise de crédito: RG, CPF, comprovante de renda dos últimos 3 meses e comprovante de residência." },
    { shortcut: "/decorado", title: "Convite para o decorado", category: "Agenda", message: "Nosso decorado abre todos os dias das 9h às 18h. Prefere visitar no sábado ou no domingo?" },
    { shortcut: "/obrigado", title: "Encerramento", category: "Fechamento", message: "Obrigado pelo contato! Qualquer dúvida sobre o seu apartamento, é só chamar por aqui." },
  ];
  const { error: qrErr } = await admin.from("quick_replies").insert(
    QUICK_REPLIES.map((q) => ({ org_id: orgId, is_demo: true, is_active: true, ...q })),
  );
  if (qrErr) throw new Error(`Falha ao inserir respostas rápidas: ${qrErr.message}`);

  // Follow-up: config é única por org. Só cria se o org ainda não tem uma —
  // sobrescrever a config real do cliente seria destrutivo.
  const { data: fuExistente } = await admin
    .from("followup_configs").select("id").eq("org_id", orgId).maybeSingle();
  let followupSteps = 0;
  if (!fuExistente?.id) {
    const { error: fuErr } = await admin.from("followup_configs").insert({
      org_id: orgId, is_demo: true, is_active: false,
      max_attempts: 3, on_limit_reached: "notify_agent",
    });
    if (fuErr) throw new Error(`Falha ao inserir configuração de follow-up: ${fuErr.message}`);

    const FU_STEPS = [
      { order: 1, delay_hours: 24, message_template: "Oi {{primeiro_nome}}! Conseguiu ver a simulação que te mandei?" },
      { order: 2, delay_hours: 72, message_template: "{{primeiro_nome}}, ainda temos unidades com entrada parcelada no Bosque Azul. Quer que eu reserve uma visita?" },
      { order: 3, delay_hours: 168, message_template: "Vou deixar por aqui, mas sigo à disposição quando quiser retomar a busca pelo seu apartamento." },
    ];
    const { error: fsErr } = await admin.from("followup_steps").insert(
      FU_STEPS.map((s) => ({ org_id: orgId, is_demo: true, ...s })),
    );
    if (fsErr) throw new Error(`Falha ao inserir etapas de follow-up: ${fsErr.message}`);
    followupSteps = FU_STEPS.length;
  }

  // Automações — pausadas. Tipos e formato batem com o automation-dispatcher
  // (actions: [{ type, params }]; só tipos que ele implementa), senão o builder
  // abre com ação vazia e ativar a automação não faz nada.
  const AUTOMATIONS = [
    {
      name: "Tarefa ao criar contato",
      description: "Cria uma tarefa de primeiro contato assim que um lead entra.",
      trigger: { type: "contact_created" },
      conditions: [],
      actions: [{ type: "create_activity", params: { title: "Fazer primeiro contato" } }],
    },
    {
      name: "Aviso de negócio em nova etapa",
      description: "Notifica o responsável quando o negócio muda de etapa.",
      trigger: { type: "deal_stage_changed" },
      conditions: [],
      actions: [{ type: "notify_agent", params: { message: "O negócio avançou de etapa: confirme os próximos passos." } }],
    },
    {
      name: "Aviso de nova conversa",
      description: "Notifica o agente quando um cliente escreve pela primeira vez.",
      trigger: { type: "message_received" },
      conditions: [],
      actions: [{ type: "notify_agent", params: { message: "Novo comprador escreveu no WhatsApp: responda no atendimento." } }],
    },
  ];
  const { data: autoRows, error: autoErr } = await admin.from("automations").insert(
    AUTOMATIONS.map((a) => ({ org_id: orgId, is_demo: true, is_active: false, ...a })),
  ).select("id");
  if (autoErr) throw new Error(`Falha ao inserir automações: ${autoErr.message}`);
  const automationIds = (autoRows ?? []).map((r) => r.id as string);

  // NPS: config única por org, mesma regra do follow-up. As respostas são
  // semeadas de todo jeito — são o que alimenta o relatório na tela.
  const { data: npsExistente } = await admin
    .from("nps_configs").select("id").eq("org_id", orgId).maybeSingle();
  if (!npsExistente?.id) {
    const { error: npsCfgErr } = await admin.from("nps_configs").insert({
      org_id: orgId, is_demo: true, is_active: false,
      delay_minutes: 60,
      active_channels: ["whatsapp"],
      message: "De 0 a 10, quanto você recomendaria nosso atendimento para um amigo?",
      thank_you_message: "Obrigado pela nota! Seu retorno ajuda a melhorar o atendimento.",
    });
    if (npsCfgErr) throw new Error(`Falha ao inserir configuração de NPS: ${npsCfgErr.message}`);
  }

  const NPS = [
    { conv: 3, contact: 2, score: 10, comment: "Corretora muito atenciosa, me ajudou do começo ao fim do financiamento." },
    { conv: 0, contact: 0, score: 9, comment: "Ótimo atendimento, só a análise de crédito demorou." },
    { conv: 1, contact: 8, score: 7, comment: "Resolveram, mas demoraram para responder no Instagram." },
    { conv: 2, contact: 11, score: 5, comment: "Faltou explicar as taxas de cartório antes." },
    { conv: 4, contact: 4, score: 9, comment: null },
  ].filter((n) => !!convIds[n.conv]);
  const { error: npsErr } = await admin.from("nps_responses").insert(
    NPS.map((n, i) => ({
      org_id: orgId, is_demo: true,
      conversation_id: convIds[n.conv],
      contact_id: contactIds[n.contact] ?? null,
      channel: CONVERSATIONS[n.conv].channel,
      score: n.score,
      comment: n.comment,
      sent_at: daysFromNow(-i - 2),
      responded_at: daysFromNow(-i - 1.5),
    })),
  );
  if (npsErr) throw new Error(`Falha ao inserir respostas de NPS: ${npsErr.message}`);

  // Emails vinculados a contatos/negócios.
  const emailAddr = (ci: number) =>
    `${FIRST_NAMES_FOR_EMAIL(CONTACTS[ci].first_name, CONTACTS[ci].last_name)}@${COMPANIES[CONTACTS[ci].company].domain}`;
  const EMAILS = [
    { contact: 0, deal: 0, direction: "outbound", status: "sent", opens: 3, subject: "Simulação de financiamento · Bosque Azul", body: "<p>Olá Mariana, segue a simulação do 2 dormitórios com o seu FGTS na entrada. Fico à disposição.</p>" },
    { contact: 8, deal: 4, direction: "outbound", status: "sent", opens: 1, subject: "Planta e memorial descritivo · Parque das Águas", body: "<p>Natália, seguem a planta do 3 dormitórios e o memorial descritivo.</p>" },
    { contact: 11, deal: 6, direction: "inbound", status: "received", opens: 0, subject: "Dúvida sobre o condomínio da Vila Verde", body: "<p>Qual o valor estimado do condomínio e o que está incluso?</p>" },
    { contact: 2, deal: 1, direction: "outbound", status: "sent", opens: 2, subject: "Contrato assinado · Parque das Águas", body: "<p>Beatriz, recebemos o contrato assinado. Parabéns pelo apartamento novo!</p>" },
  ];
  const { error: emailErr } = await admin.from("emails").insert(
    EMAILS.map((e, i) => ({
      org_id: orgId, is_demo: true,
      contact_id: contactIds[e.contact] ?? null,
      deal_id: dealIds[e.deal] ?? null,
      direction: e.direction,
      subject: e.subject,
      body_html: e.body,
      from_email: e.direction === "outbound" ? "vendas@imobiliaria-exemplo.com.br" : emailAddr(e.contact),
      to_emails: e.direction === "outbound" ? [emailAddr(e.contact)] : ["vendas@imobiliaria-exemplo.com.br"],
      status: e.status,
      open_count: e.opens,
      sent_at: daysFromNow(-i - 1),
    })),
  );
  if (emailErr) throw new Error(`Falha ao inserir emails: ${emailErr.message}`);

  // Metas de vendas do mês corrente (progresso é calculado ao vivo pelos deals ganhos).
  const now = new Date();
  const { error: goalErr } = await admin.from("sales_goals").insert([
    { org_id: orgId, is_demo: true, goal_type: "revenue", target_value: 1500000, current_value: 0, period_month: now.getUTCMonth() + 1, period_year: now.getUTCFullYear(), assign_type: "team", user_id: null, team_id: null },
    { org_id: orgId, is_demo: true, goal_type: "deals", target_value: 6, current_value: 0, period_month: now.getUTCMonth() + 1, period_year: now.getUTCFullYear(), assign_type: "team", user_id: null, team_id: null },
  ]);
  if (goalErr) throw new Error(`Falha ao inserir metas: ${goalErr.message}`);

  // Histórico de lead scoring para alguns contatos.
  const SCORES = [
    { contact: 0, points: 15, reason: "Abriu a simulação por e-mail" },
    { contact: 0, points: 10, reason: "Respondeu no WhatsApp" },
    { contact: 8, points: 20, reason: "Visitou o decorado" },
    { contact: 11, points: 5, reason: "Pediu a planta" },
    { contact: 2, points: 25, reason: "Contrato assinado" },
  ];
  const { error: scoreErr } = await admin.from("lead_score_history").insert(
    SCORES.map((s) => ({
      org_id: orgId, is_demo: true,
      contact_id: contactIds[s.contact],
      points: s.points, reason: s.reason,
    })),
  );
  if (scoreErr) throw new Error(`Falha ao inserir histórico de lead scoring: ${scoreErr.message}`);

  // O resto da plataforma (agenda, conhecimento, campanhas, voz, reunião...).
  const plataforma = await semearPlataforma(admin, {
    orgId, userId, contactIds, dealIds, productIds, automationIds, convIds,
  });

  return {
    skipped: false as const,
    counts: {
      companies: companyIds.length,
      contacts: contactIds.length,
      products: PRODUCTS.length,
      deals: dealIds.length,
      activities: activities.length,
      conversations: convIds.length,
      messages: messages.length + (audioDemo ? 1 : 0),
      quick_replies: QUICK_REPLIES.length,
      followup_steps: followupSteps,
      automations: AUTOMATIONS.length,
      nps_responses: NPS.length,
      emails: EMAILS.length,
      sales_goals: 2,
      lead_score_history: SCORES.length,
      deal_products: itens.length,
      ...plataforma,
    },
  };
}

// ---- Clear -------------------------------------------------------------------

async function clear(admin: Admin, orgId: string) {
  // Ordem de dependência: filhos antes dos pais. Conversas/emails/scores
  // referenciam contatos/deals, então saem antes deles; mensagens antes das conversas.
  const order: Array<{ table: string; key: keyof typeof counts }> = [
    { table: "nps_responses", key: "nps_responses" },
    { table: "conversation_messages", key: "messages" },
    { table: "conversations", key: "conversations" },
    { table: "emails", key: "emails" },
    { table: "lead_score_history", key: "lead_score_history" },
    { table: "sales_goals", key: "sales_goals" },
    { table: "activities", key: "activities" },
    { table: "deals", key: "deals" },
    { table: "contacts", key: "contacts" },
    { table: "companies", key: "companies" },
    { table: "products", key: "products" },
    { table: "quick_replies", key: "quick_replies" },
    { table: "followup_steps", key: "followup_steps" },
    { table: "followup_configs", key: "followup_configs" },
    { table: "automations", key: "automations" },
    { table: "nps_configs", key: "nps_configs" },
  ];
  const counts = {
    messages: 0, conversations: 0, emails: 0, lead_score_history: 0, sales_goals: 0,
    activities: 0, deals: 0, contacts: 0, companies: 0, products: 0,
    quick_replies: 0, followup_steps: 0, followup_configs: 0, automations: 0,
    nps_configs: 0, nps_responses: 0,
  };

  const extras: Record<string, number> = {};
  const limparTabela = async (table: string) => {
    const { data, error } = await admin.from(table).delete().eq("org_id", orgId).eq("is_demo", true).select("id");
    if (error) throw new Error(`Falha ao limpar ${table}: ${error.message}`);
    extras[table] = (data ?? []).length;
  };
  // Ligações e reuniões apontam para atividades e negócios: saem antes do núcleo.
  for (const table of TABELAS_ANTES_DO_NUCLEO) await limparTabela(table);

  for (const { table, key } of order) {
    const { data, error } = await admin
      .from(table)
      .delete()
      .eq("org_id", orgId)
      .eq("is_demo", true)
      .select("id");
    if (error) throw new Error(`Falha ao limpar ${table}: ${error.message}`);
    counts[key] = (data ?? []).length;
  }

  // Canais saem depois das conversas, que apontam para eles.
  for (const table of TABELAS_DEPOIS_DO_NUCLEO) await limparTabela(table);

  // Áudios da demo no bucket: as linhas já saíram, os arquivos ficariam órfãos.
  // Cada conversa demo tem sua pasta sob {org}/audio/{conversation_id}, e os ids
  // já não existem mais — então varremos o que sobrou de mp3 de demo por nome.
  try {
    const { data: pastas } = await admin.storage.from("whatsapp-media").list(`${orgId}/audio`);
    for (const pasta of pastas ?? []) {
      const prefixo = `${orgId}/audio/${pasta.name}`;
      const { data: arquivos } = await admin.storage.from("whatsapp-media").list(prefixo);
      const demo = (arquivos ?? [])
        .filter((a) => a.name.startsWith("demo-"))
        .map((a) => `${prefixo}/${a.name}`);
      if (demo.length > 0) await admin.storage.from("whatsapp-media").remove(demo);
    }
  } catch (err) {
    // Arquivo órfão não impede a limpeza dos dados: registra e segue.
    console.error("[demo-data] falha ao limpar áudios do bucket:", err);
  }

  return { counts: { ...counts, ...extras } };
}

// ---- Handler -----------------------------------------------------------------

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Conta pendente ou desativada não usa a function (RLS não vale aqui: service role).
    const acesso = await usuarioAprovado(req, admin, { exigirAdmin: true });
    if (!acesso.ok) return json({ error: acesso.erro }, acesso.status);
    const user = { id: acesso.userId };

    const { data: profile } = await admin
      .from("profiles")
      .select("org_id")
      .eq("id", user.id)
      .maybeSingle();
    const orgId = profile?.org_id as string | undefined;
    if (!orgId) return json({ error: "Organização não encontrada" }, 400);

    const body = await req.json().catch(() => ({}));
    const action = body.action;

    if (action === "seed") {
      const result = await seed(admin, orgId, user.id);
      if (result.skipped) {
        return json({ ok: true, action, skipped: true });
      }
      return json({ ok: true, action, counts: result.counts });
    }

    if (action === "clear") {
      const result = await clear(admin, orgId);
      return json({ ok: true, action, counts: result.counts });
    }

    return json({ error: "Ação inválida. Use 'seed' ou 'clear'." }, 400);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Erro inesperado" }, 500);
  }
});
