// Feed SUBIDO AI desta solução (protocolo subido-feed v1, kit 1.1). Entrega dados SÓ DE LEITURA para o
// My Dashboard montar painéis. Pública (verify_jwt = false) e protegida pela chave gerada em
// Configurações › Integrações › SUBIDO AI: no banco fica só o SHA-256 da chave.
//
// GET /functions/v1/subido-feed                                → manifesto
// GET /functions/v1/subido-feed?dataset=<id>&cursor=&limit=500 → { rows, next_cursor, has_more }
//
// A lógica do protocolo mora em ./feed-core.ts (igual em toda solução). Aqui fica só o que é desta
// solução: o bloco CONFIGURAÇÃO abaixo.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  type Access,
  type DatasetDef,
  type FeedStore,
  type Row,
  cursorFilter,
  handle,
  idsIn,
  maskPhones,
  nameOf,
  sameToken,
} from "./feed-core.ts";

// ============================== CONFIGURAÇÃO DESTA SOLUÇÃO ==============================

const SOLUTION = { id: "flow-crm", name: "Flow CRM" };

/** false = uma empresa por instalação; true = várias empresas na mesma instalação (multi-tenant). */
const MULTI_TENANT = true;

/**
 * Onde fica o hash da chave. Instalação nova: a tabela subido_feed_settings da skill. Solução que já
 * guardava a chave em outro lugar (ex.: nina_settings.feed_api_key_hash): aponte para lá.
 * orgColumn só em multiempresa (uma linha por empresa).
 */
const SETTINGS = { table: "subido_feed_settings", hashColumn: "api_key_hash", orgColumn: "org_id" };

/**
 * Tabelas de apoio para trocar id por nome (etapa, responsável...). A busca é só pelos ids da página.
 * key = coluna da tabela de apoio que guarda o id (padrão "id"). Responsável que é auth.users.id costuma
 * estar em profiles.user_id: { table: "profiles", key: "user_id", label: "full_name" }.
 */
const LOOKUPS: Record<string, { table: string; label: string; key?: string }> = {
  // profiles.id é o próprio auth.users.id nesta solução (não há profiles.user_id)
  pessoas: { table: "profiles", key: "id", label: "full_name" },
  etapas: { table: "pipeline_stages", label: "name" },
  motivos_perda: { table: "loss_reasons", label: "label" },
  empresas: { table: "companies", label: "name" },
  contas_canal: { table: "channel_accounts", label: "label" },
};

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

const DATASETS: DatasetDef[] = [
  {
    id: "negocios",
    label: "Negócios",
    description: "Oportunidades: valor, etapa, responsável e resultado.",
    table: "deals",
    cursor: "updated_at",
    select:
      "id, org_id, title, value, currency, stage_id, status, probability, ai_close_probability, loss_reason_id, owner_id, company_id, close_date, closed_at, is_demo, created_at, updated_at",
    tenantColumn: "org_id",
    lookups: { etapas: "stage_id", motivos_perda: "loss_reason_id", pessoas: "owner_id", empresas: "company_id" },
    revision: 1,
    columns: [
      { name: "id", type: "text" },
      { name: "titulo", type: "text" },
      { name: "valor", type: "currency" },
      { name: "moeda", type: "text" },
      { name: "etapa", type: "text" },
      { name: "status", type: "text" },
      { name: "probabilidade", type: "number" },
      { name: "probabilidade_ia", type: "number" },
      { name: "motivo_perda", type: "text" },
      { name: "responsavel", type: "text" },
      { name: "empresa", type: "text" },
      { name: "data_prevista", type: "date" },
      { name: "fechado_em", type: "date" },
      { name: "demo", type: "boolean" },
      { name: "criado_em", type: "date" },
      { name: "atualizado_em", type: "date" },
    ],
    map: (r: Row, l) => ({
      id: r.id,
      titulo: maskPhones(r.title),
      valor: num(r.value),
      moeda: r.currency,
      etapa: nameOf(l.etapas, r.stage_id),
      status: r.status,
      probabilidade: num(r.probability),
      probabilidade_ia: num(r.ai_close_probability),
      motivo_perda: nameOf(l.motivos_perda, r.loss_reason_id),
      responsavel: nameOf(l.pessoas, r.owner_id),
      empresa: maskPhones(nameOf(l.empresas, r.company_id)),
      data_prevista: r.close_date,
      fechado_em: r.closed_at,
      demo: r.is_demo,
      criado_em: r.created_at,
      atualizado_em: r.updated_at,
    }),
  },
  {
    id: "contatos",
    label: "Contatos",
    description: "Leads e clientes: status, pontuação, origem e responsável (sem dados pessoais).",
    table: "contacts",
    cursor: "updated_at",
    select: "id, org_id, status, lead_score, source, title, owner_id, company_id, is_active, is_demo, created_at, updated_at",
    tenantColumn: "org_id",
    lookups: { pessoas: "owner_id", empresas: "company_id" },
    revision: 1,
    columns: [
      { name: "id", type: "text" },
      { name: "status", type: "text" },
      { name: "pontuacao", type: "number" },
      { name: "origem", type: "text" },
      { name: "cargo", type: "text" },
      { name: "responsavel", type: "text" },
      { name: "empresa", type: "text" },
      { name: "ativo", type: "boolean" },
      { name: "demo", type: "boolean" },
      { name: "criado_em", type: "date" },
      { name: "atualizado_em", type: "date" },
    ],
    map: (r: Row, l) => ({
      id: r.id,
      status: r.status,
      pontuacao: num(r.lead_score),
      origem: maskPhones(r.source),
      cargo: maskPhones(r.title),
      responsavel: nameOf(l.pessoas, r.owner_id),
      empresa: maskPhones(nameOf(l.empresas, r.company_id)),
      ativo: r.is_active,
      demo: r.is_demo,
      criado_em: r.created_at,
      atualizado_em: r.updated_at,
    }),
  },
  {
    id: "empresas",
    label: "Empresas",
    description: "Empresas cadastradas: setor, porte e responsável.",
    table: "companies",
    cursor: "updated_at",
    select: "id, org_id, name, industry, size, owner_id, is_demo, created_at, updated_at",
    tenantColumn: "org_id",
    lookups: { pessoas: "owner_id" },
    revision: 1,
    columns: [
      { name: "id", type: "text" },
      { name: "nome", type: "text" },
      { name: "setor", type: "text" },
      { name: "porte", type: "text" },
      { name: "responsavel", type: "text" },
      { name: "demo", type: "boolean" },
      { name: "criado_em", type: "date" },
      { name: "atualizado_em", type: "date" },
    ],
    map: (r: Row, l) => ({
      id: r.id,
      nome: maskPhones(r.name),
      setor: r.industry,
      porte: r.size,
      responsavel: nameOf(l.pessoas, r.owner_id),
      demo: r.is_demo,
      criado_em: r.created_at,
      atualizado_em: r.updated_at,
    }),
  },
  {
    id: "atividades",
    label: "Atividades",
    description: "Ligações, e-mails, reuniões, tarefas e mudanças de etapa (sem o texto).",
    table: "activities",
    cursor: "created_at",
    select: "id, org_id, type, user_id, due_date, completed_at, is_demo, created_at",
    tenantColumn: "org_id",
    lookups: { pessoas: "user_id" },
    revision: 1,
    columns: [
      { name: "id", type: "text" },
      { name: "tipo", type: "text" },
      { name: "responsavel", type: "text" },
      { name: "prazo", type: "date" },
      { name: "concluida_em", type: "date" },
      { name: "demo", type: "boolean" },
      { name: "criado_em", type: "date" },
    ],
    map: (r: Row, l) => ({
      id: r.id,
      tipo: r.type,
      responsavel: nameOf(l.pessoas, r.user_id),
      prazo: r.due_date,
      concluida_em: r.completed_at,
      demo: r.is_demo,
      criado_em: r.created_at,
    }),
  },
  {
    id: "conversas",
    label: "Conversas",
    description: "Atendimentos por canal: status, atendente, tempo de resposta e SLA (sem mensagens).",
    table: "conversations",
    cursor: "updated_at",
    select:
      "id, org_id, status, channel, provider, channel_account_id, assigned_to, unread_count, last_message_at, first_response_at, first_response_minutes, sla_breached, resolved_at, is_demo, created_at, updated_at",
    tenantColumn: "org_id",
    lookups: { contas_canal: "channel_account_id", pessoas: "assigned_to" },
    revision: 1,
    columns: [
      { name: "id", type: "text" },
      { name: "status", type: "text" },
      { name: "canal", type: "text" },
      { name: "provedor", type: "text" },
      { name: "conta_canal", type: "text" },
      { name: "atendente", type: "text" },
      { name: "nao_lidas", type: "number" },
      { name: "ultima_mensagem_em", type: "date" },
      { name: "primeira_resposta_em", type: "date" },
      { name: "minutos_primeira_resposta", type: "number" },
      { name: "sla_estourado", type: "boolean" },
      { name: "resolvida_em", type: "date" },
      { name: "demo", type: "boolean" },
      { name: "criado_em", type: "date" },
      { name: "atualizado_em", type: "date" },
    ],
    map: (r: Row, l) => ({
      id: r.id,
      status: r.status,
      canal: r.channel,
      provedor: r.provider,
      conta_canal: maskPhones(nameOf(l.contas_canal, r.channel_account_id)),
      atendente: nameOf(l.pessoas, r.assigned_to),
      nao_lidas: num(r.unread_count),
      ultima_mensagem_em: r.last_message_at,
      primeira_resposta_em: r.first_response_at,
      minutos_primeira_resposta: num(r.first_response_minutes),
      sla_estourado: r.sla_breached,
      resolvida_em: r.resolved_at,
      demo: r.is_demo,
      criado_em: r.created_at,
      atualizado_em: r.updated_at,
    }),
  },
  {
    id: "agendamentos",
    label: "Agendamentos",
    description: "Reuniões marcadas: status, origem, horário, responsável e comparecimento.",
    table: "appointments",
    cursor: "updated_at",
    select: "id, org_id, status, source, starts_at, ends_at, owner_id, confirmed_at, no_show_marked_at, created_at, updated_at",
    tenantColumn: "org_id",
    lookups: { pessoas: "owner_id" },
    revision: 1,
    columns: [
      { name: "id", type: "text" },
      { name: "status", type: "text" },
      { name: "origem", type: "text" },
      { name: "inicio", type: "date" },
      { name: "fim", type: "date" },
      { name: "responsavel", type: "text" },
      { name: "confirmado_em", type: "date" },
      { name: "nao_compareceu_em", type: "date" },
      { name: "criado_em", type: "date" },
      { name: "atualizado_em", type: "date" },
    ],
    map: (r: Row, l) => ({
      id: r.id,
      status: r.status,
      origem: r.source,
      inicio: r.starts_at,
      fim: r.ends_at,
      responsavel: nameOf(l.pessoas, r.owner_id),
      confirmado_em: r.confirmed_at,
      nao_compareceu_em: r.no_show_marked_at,
      criado_em: r.created_at,
      atualizado_em: r.updated_at,
    }),
  },
  {
    id: "ligacoes",
    label: "Ligações",
    description: "Ligações por voz: direção, status, finalidade e duração (sem gravação nem transcrição).",
    table: "calls",
    cursor: "updated_at",
    select: "id, org_id, direction, status, purpose, started_at, ended_at, duration_seconds, created_by, created_at, updated_at",
    tenantColumn: "org_id",
    lookups: { pessoas: "created_by" },
    revision: 1,
    columns: [
      { name: "id", type: "text" },
      { name: "direcao", type: "text" },
      { name: "status", type: "text" },
      { name: "finalidade", type: "text" },
      { name: "inicio", type: "date" },
      { name: "fim", type: "date" },
      { name: "duracao_segundos", type: "number" },
      { name: "criado_por", type: "text" },
      { name: "criado_em", type: "date" },
      { name: "atualizado_em", type: "date" },
    ],
    map: (r: Row, l) => ({
      id: r.id,
      direcao: r.direction,
      status: r.status,
      finalidade: r.purpose,
      inicio: r.started_at,
      fim: r.ended_at,
      duracao_segundos: num(r.duration_seconds),
      criado_por: nameOf(l.pessoas, r.created_by),
      criado_em: r.created_at,
      atualizado_em: r.updated_at,
    }),
  },
];

// ============================ FIM DA CONFIGURAÇÃO (não editar abaixo) ============================

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

// lookup citado num conjunto sem entrada em LOOKUPS: a função recusa subir meio configurada
const PROBLEMS = DATASETS.flatMap((d) =>
  Object.keys(d.lookups ?? {})
    .filter((key) => !LOOKUPS[key])
    .map((key) => `conjunto "${d.id}": lookup "${key}" não existe em LOOKUPS.`),
);

const store: FeedStore = {
  multiTenant: MULTI_TENANT,

  async verify(providedHash: string): Promise<Access> {
    if (!MULTI_TENANT) {
      // uma linha só (singleton) guarda a chave da instalação
      const { data, error } = await db
        .from(SETTINGS.table)
        .select(SETTINGS.hashColumn)
        .not(SETTINGS.hashColumn, "is", null)
        .limit(1)
        .maybeSingle();
      if (error) return { state: "error", detail: error };
      const expected = (data as Record<string, string | null> | null)?.[SETTINGS.hashColumn];
      if (!expected) return { state: "off" };
      return providedHash && sameToken(providedHash, expected)
        ? { state: "ok", org: null }
        : { state: "invalid" };
    }
    // multiempresa: a chave diz a empresa (hash de chave aleatória de 24 bytes: buscar por ele é seguro)
    if (providedHash) {
      const { data, error } = await db
        .from(SETTINGS.table)
        .select(SETTINGS.orgColumn)
        .eq(SETTINGS.hashColumn, providedHash)
        .maybeSingle();
      if (error) return { state: "error", detail: error };
      const org = (data as Record<string, string | null> | null)?.[SETTINGS.orgColumn];
      if (org) return { state: "ok", org: String(org) };
    }
    const { count, error } = await db
      .from(SETTINGS.table)
      .select(SETTINGS.hashColumn, { count: "exact", head: true })
      .not(SETTINGS.hashColumn, "is", null);
    if (error) return { state: "error", detail: error };
    return count ? { state: "invalid" } : { state: "off" };
  },

  async page(def, { after, limit, org }) {
    let query = db
      .from(def.table)
      .select(def.select)
      // linha sem valor de cursor não pagina: fica de fora em vez de travar o feed
      .not(def.cursor, "is", null)
      .order(def.cursor, { ascending: true })
      .order("id", { ascending: true })
      .limit(limit);
    if (org) query = query.eq(def.tenantColumn!, org);
    if (after) query = query.or(cursorFilter(def.cursor, after));
    const { data, error } = await query;
    return error ? { error } : { rows: (data ?? []) as unknown as Row[] };
  },

  async lookups(def, _org, rows) {
    const out: Record<string, Map<string, string>> = {};
    for (const [key, fields] of Object.entries(def.lookups ?? {})) {
      const l = LOOKUPS[key];
      const idColumn = l.key ?? "id";
      const names = new Map<string, string>();
      const ids = idsIn(rows, fields);
      // em blocos de 100: a lista de ids vai na URL da consulta
      for (let i = 0; i < ids.length; i += 100) {
        const { data, error } = await db
          .from(l.table)
          .select(`${idColumn}, ${l.label}`)
          .in(idColumn, ids.slice(i, i + 100));
        if (error) throw new Error(`lookup ${key}: ${error.message}`);
        for (const r of (data ?? []) as unknown as Row[])
          names.set(String(r[idColumn]), String(r[l.label] ?? ""));
      }
      out[key] = names;
    }
    return out;
  },
};

Deno.serve((req) =>
  handle(req, { solution: SOLUTION, datasets: DATASETS, store, problems: PROBLEMS }),
);
