// Webhook de entrada genérico (Sprint 11, Fase 2). Contrato em WEBHOOKS.md.
//
// Qualquer solução do Viver de IA (ou n8n, Make, um formulário) chama esta URL com
// a chave criada em Configurações > Integrações > Webhooks:
//   Authorization: Bearer fcrm_...   (ou x-webhook-token / x-api-key)
//   ou, para quem não consegue mandar header, a chave na própria URL: ?token=fcrm_...
//
// O contato é achado pelo e-mail, depois pelo telefone e, por fim, pelo usuário
// do Instagram (instagram_user, guardado em custom_fields.instagram): é assim que
// o dm.sent do InstaReply, sem e-mail nem telefone, vira lead.
//
// O corpo pode vir em quatro formatos:
//   1. Ação do CRM:        { "action": "contact.upsert", "data": { ... } }
//   2. Evento de solução:  { "event": "contract.signed", "data": { ... } }  (envelope
//      no mesmo formato que o FlowCRM manda na saída)
//   3. Plano:              { "nome": "...", "email": "...", "telefone": "..." }
//      tratado como lead.created, para quem só sabe mandar a linha do lead.
//   4. Lista de qualquer um dos anteriores (lote do TypeFlow): cada item é
//      processado e registrado à parte; a resposta traz total, inserted, failed
//      e o resultado de cada item. Idempotência por item: o `id` do item.
//
// lead.created aceita a origem de mídia (data.utm, data.ad e utm_* soltos, como o
// Gestor de Tráfego Subido manda): grava no contato no primeiro toque e o negócio
// aberto herda. Ver _shared/origemDoLead.ts e docs/INTEGRACAO-GESTOR-DE-TRAFEGO.md.
//
// Idempotency-Key (ou o `id` do envelope) evita processar a mesma chamada duas
// vezes: a repetição devolve a resposta original com "duplicate": true.
// Toda chamada autenticada fica em webhook_inbound_logs.
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import {
  etapasDaOrganizacao, etapasDoFunil, type Funil, funilDoNegocio, funilPadrao, funisDaOrganizacao, garantirNegocioAberto,
  primeiraEtapaDoFunil, referenciaDoFunil, resolverEtapaPorNome, resolverFunil,
} from "../_shared/negocio.ts";
import { chaveDoItem, lerCorpo, type ResultadoItem, resumoDoLote } from "../_shared/webhookLote.ts";
import { CAMPO_INSTAGRAM, type Dados, lerPessoa, type Pessoa, primeiro, rotuloDaPessoa, texto, UUID_VALIDO } from "../_shared/entradaPessoa.ts";
import { etapaSeguinte, urlDoFechaMaisValida } from "../_shared/fechamais.ts";
import { camposDeOrigemDe, type OrigemDoLead, origemDoLead, semCamposDeOrigem } from "../_shared/origemDoLead.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// Chaves da API REST (tabela api_keys); as do webhook são fcrm_ + hex e nunca começam assim.
const PREFIXO_CHAVE_API = "fcrm_live_";

class ErroEntrada extends Error {
  constructor(public status: number, mensagem: string) {
    super(mensagem);
  }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

async function sha256Hex(texto: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function numero(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[^\d,.-]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

// ---------------------------------------------------------------------------
// Operações no CRM
// ---------------------------------------------------------------------------

/** Trecho do funil pedido que volta na mensagem de erro. */
const MAX_FUNIL_NO_ERRO = 80;

interface Ctx {
  admin: SupabaseClient;
  orgId: string;
  origemPadrao: string;
  /** Funis da organização, lidos uma vez por chamada (um lote resolve o funil item a item). */
  funis?: Funil[];
}

async function acharContato(ctx: Ctx, pessoa: Pessoa): Promise<{ id: string } | null> {
  if (pessoa.email) {
    const { data } = await ctx.admin.from("contacts").select("id")
      .eq("org_id", ctx.orgId).ilike("email", padraoExato(pessoa.email)).is("merged_into_id", null).limit(1).maybeSingle();
    if (data) return data;
  }
  if (pessoa.telefone) {
    // Interpolar no .or é seguro só porque normalizarTelefone devolve dígitos.
    const { data } = await ctx.admin.from("contacts").select("id")
      .eq("org_id", ctx.orgId).is("merged_into_id", null)
      .or(`whatsapp_phone.eq.${pessoa.telefone},phone.eq.${pessoa.telefone}`).limit(1).maybeSingle();
    if (data) return data;
  }
  if (pessoa.instagram) {
    const { data } = await ctx.admin.from("contacts").select("id")
      .eq("org_id", ctx.orgId).is("merged_into_id", null)
      .eq(`custom_fields->>${CAMPO_INSTAGRAM}`, pessoa.instagram).limit(1).maybeSingle();
    if (data) return data;
  }
  return null;
}

/** Outro contato da organização já usa este usuário do Instagram? */
async function instagramDeOutroContato(ctx: Ctx, contatoId: string, usuario: string): Promise<boolean> {
  const { data } = await ctx.admin.from("contacts").select("id")
    .eq("org_id", ctx.orgId).is("merged_into_id", null)
    .eq(`custom_fields->>${CAMPO_INSTAGRAM}`, usuario).neq("id", contatoId).limit(1).maybeSingle();
  return !!data;
}

/**
 * Campos extras de um contato que já existe. Nos eventos de solução vale a
 * mesma regra dos outros campos: só preenche o que está vazio. O Instagram é
 * chave de busca: nunca troca o que o contato já tem e não entra quando outro
 * contato da organização já o usa (o índice único no banco é a última barreira).
 * Devolve null quando não há nada novo a gravar.
 */
async function mesclarCamposExtras(ctx: Ctx, contatoId: string, atuais: Dados, novos: Dados, sobrescrever: boolean): Promise<Dados | null> {
  const entrada = { ...novos };
  const instagramNovo = texto(entrada[CAMPO_INSTAGRAM]);
  if (instagramNovo && (texto(atuais[CAMPO_INSTAGRAM]) || await instagramDeOutroContato(ctx, contatoId, instagramNovo))) {
    delete entrada[CAMPO_INSTAGRAM];
  }
  if (!Object.keys(entrada).length) return null;
  const preenchidos = Object.fromEntries(Object.entries(atuais).filter(([, v]) => v !== null && v !== undefined && v !== ""));
  return sobrescrever ? { ...atuais, ...entrada } : { ...entrada, ...preenchidos };
}

/** Texto para o ilike casar só o valor exato: `%`, `_` e `\` deixam de ser curinga. */
function padraoExato(valor: string): string {
  return valor.replace(/[\\%_]/g, "\\$&");
}

async function garantirEmpresa(ctx: Ctx, nome: string): Promise<string> {
  const { data } = await ctx.admin.from("companies").select("id").eq("org_id", ctx.orgId).ilike("name", padraoExato(nome)).limit(1).maybeSingle();
  if (data) return data.id;
  const { data: criada, error } = await ctx.admin.from("companies").insert({ org_id: ctx.orgId, name: nome }).select("id").single();
  if (error) throw new ErroEntrada(500, `Falha ao criar a empresa: ${error.message}`);
  return criada.id;
}

async function aplicarTag(ctx: Ctx, contatoId: string, nome: string, cor = "#6366f1") {
  let { data: tag } = await ctx.admin.from("tags").select("id").eq("org_id", ctx.orgId).ilike("name", padraoExato(nome)).limit(1).maybeSingle();
  if (!tag) {
    const { data: criada, error } = await ctx.admin.from("tags").insert({ org_id: ctx.orgId, name: nome, color: cor }).select("id").single();
    if (error) throw new ErroEntrada(500, `Falha ao criar a tag ${nome}: ${error.message}`);
    tag = criada;
  }
  const { error } = await ctx.admin.from("contact_tags").upsert(
    { contact_id: contatoId, tag_id: tag!.id },
    { onConflict: "contact_id,tag_id", ignoreDuplicates: true },
  );
  if (error) throw new ErroEntrada(500, `Falha ao aplicar a tag ${nome}: ${error.message}`);
}

/**
 * Cria ou atualiza o contato. `sobrescrever` (contact.upsert) grava todo campo
 * enviado; nos eventos de solução só preenche o que está vazio, para um evento
 * de pagamento não trocar o nome que o vendedor corrigiu à mão.
 */
async function upsertContato(ctx: Ctx, dados: Dados, sobrescrever: boolean, exigir = true) {
  const pessoa = lerPessoa(dados);
  if (!pessoa.email && !pessoa.telefone && !pessoa.instagram) {
    if (!exigir) return null;
    throw new ErroEntrada(422, "Informe e-mail, telefone ou usuário do Instagram do contato (em data, data.contact ou data.lead).");
  }

  const existente = await acharContato(ctx, pessoa);
  const empresaId = pessoa.empresa ? await garantirEmpresa(ctx, pessoa.empresa) : null;
  const campos: Dados = {
    first_name: pessoa.primeiroNome,
    last_name: pessoa.sobrenome,
    email: pessoa.email,
    whatsapp_phone: pessoa.telefone,
    company_id: empresaId,
    custom_fields: pessoa.camposExtras,
  };

  let contatoId: string;
  let criado = false;
  if (existente) {
    contatoId = existente.id;
    const { data: atual } = await ctx.admin.from("contacts")
      .select("first_name, last_name, email, whatsapp_phone, phone, company_id, custom_fields").eq("id", contatoId).single();
    const mudancas: Dados = {};
    for (const [k, v] of Object.entries(campos)) {
      if (v === null || v === undefined) continue;
      if (k === "custom_fields") {
        const extras = await mesclarCamposExtras(ctx, contatoId, (atual?.custom_fields as Dados | null) ?? {}, v as Dados, sobrescrever);
        if (extras) mudancas.custom_fields = extras;
      } else if (k === "whatsapp_phone" && (atual?.phone === v || atual?.whatsapp_phone === v)) {
        continue;
      } else if (sobrescrever || !(atual as Dados | null)?.[k]) {
        mudancas[k] = v;
      }
    }
    if (Object.keys(mudancas).length) {
      const { error } = await ctx.admin.from("contacts").update({ ...mudancas, updated_at: new Date().toISOString() }).eq("id", contatoId);
      if (error) throw new ErroEntrada(error.code === "23505" ? 409 : 500, `Falha ao atualizar o contato: ${error.message}`);
    }
  } else {
    const { data: novo, error } = await ctx.admin.from("contacts").insert({
      org_id: ctx.orgId,
      ...Object.fromEntries(Object.entries(campos).filter(([, v]) => v !== null)),
      first_name: rotuloDaPessoa(pessoa),
      status: "lead",
      source: pessoa.origem ?? ctx.origemPadrao,
    }).select("id").single();
    if (error) {
      // Corrida com outra chamada do mesmo lead: adota quem gravou primeiro.
      const vencedor = error.code === "23505" ? await acharContato(ctx, pessoa) : null;
      if (!vencedor) throw new ErroEntrada(500, `Falha ao criar o contato: ${error.message}`);
      contatoId = vencedor.id;
    } else {
      contatoId = novo.id;
      criado = true;
    }
  }

  for (const tag of pessoa.tags) await aplicarTag(ctx, contatoId, tag);
  return { contatoId, criado, pessoa };
}

/**
 * Etapa pelo nome, a partir de um funil de referência. Em negócio novo a
 * referência é o funil padrão; em negócio existente é o funil dele, e o nome
 * nunca o tira de lá (`soNoFunil`).
 */
async function etapaPorNome(ctx: Ctx, nome: string | null, pipelineId: string | null, soNoFunil = false): Promise<string | null> {
  if (!nome) return null;
  const achada = resolverEtapaPorNome(await etapasDaOrganizacao(ctx.admin, ctx.orgId), nome, pipelineId, { soNoFunil });
  if ("etapa" in achada) return achada.etapa.id;
  if (achada.erro === "ambigua") throw new ErroEntrada(422, `Mais de um funil tem a etapa "${nome}". Renomeie uma delas ou crie o negócio pela API, que aceita o funil.`);
  throw new ErroEntrada(422, soNoFunil ? `Etapa "${nome}" não existe no funil deste negócio.` : `Etapa "${nome}" não existe no funil.`);
}

async function primeiraEtapa(ctx: Ctx, pipelineId: string | null): Promise<string | null> {
  if (!pipelineId) return null;
  return primeiraEtapaDoFunil(await etapasDaOrganizacao(ctx.admin, ctx.orgId), pipelineId)?.id ?? null;
}

async function negocioAbertoDoContato(ctx: Ctx, contatoId: string): Promise<string | null> {
  const { data } = await ctx.admin.from("deals").select("id").eq("org_id", ctx.orgId)
    .eq("contact_id", contatoId).eq("status", "open").order("created_at", { ascending: false }).limit(1).maybeSingle();
  return data?.id ?? null;
}

function blocoNegocio(dados: Dados): Dados {
  const n = primeiro(dados, "deal", "negocio", "opportunity", "oportunidade");
  return n && typeof n === "object" ? n as Dados : dados;
}

/**
 * Funil pedido no corpo (`pipeline`, `funil` ou `pipeline_id`, no bloco do negócio
 * ou no topo), por id ou nome. Sem pedido, devolve null e vale o funil padrão.
 * Funil que não existe é erro: o lead cairia no padrão sem ninguém perceber.
 */
async function funilPedido(ctx: Ctx, dados: Dados): Promise<string | null> {
  const negocio = blocoNegocio(dados);
  const referencia = (negocio === dados ? null : referenciaDoFunil(negocio, { noBlocoDoNegocio: true })) ?? referenciaDoFunil(dados);
  if (!referencia) return null;
  // O que veio no corpo volta na resposta e vai para o log: só um trecho.
  const citado = referencia.slice(0, MAX_FUNIL_NO_ERRO);
  ctx.funis ??= await funisDaOrganizacao(ctx.admin, ctx.orgId);
  const achado = resolverFunil(ctx.funis, referencia);
  if (!("funil" in achado)) {
    throw new ErroEntrada(422, achado.erro === "ambiguo"
      ? `Mais de um funil se chama "${citado}". Informe o id do funil em pipeline_id.`
      : `Funil "${citado}" não existe. Confira o nome em Negócios ou informe o id em pipeline_id.`);
  }
  // Funil sem etapa não recebe negócio: avisar aqui evita contato criado sem negócio.
  const etapas = await etapasDoFunil(ctx.admin, ctx.orgId, achado.funil.id);
  if (!etapas.length) throw new ErroEntrada(422, `O funil "${achado.funil.name.slice(0, MAX_FUNIL_NO_ERRO)}" ainda não tem etapas. Crie ao menos uma etapa em Negócios.`);
  return achado.funil.id;
}

async function criarNegocio(ctx: Ctx, dados: Dados) {
  // Antes do contato: funil inválido não deixa contato criado pela metade.
  const pedido = await funilPedido(ctx, dados);
  const contato = await upsertContato(ctx, dados, false, false);
  const n = blocoNegocio(dados);
  const titulo = texto(primeiro(n, "title", "titulo", "name", "nome_negocio"))
    ?? `Negócio ${contato?.pessoa.primeiroNome ?? ""}`.trim();
  const funil = pedido ?? await funilPadrao(ctx.admin, ctx.orgId);
  // Com funil pedido, o nome da etapa nunca tira o negócio dele.
  const etapa = (await etapaPorNome(ctx, texto(primeiro(n, "stage", "etapa")), funil, pedido !== null)) ?? await primeiraEtapa(ctx, funil);
  const { data, error } = await ctx.admin.from("deals").insert({
    org_id: ctx.orgId,
    title: titulo,
    value: numero(primeiro(n, "value", "valor", "amount")) ?? 0,
    contact_id: contato?.contatoId ?? null,
    stage_id: etapa,
    status: "open",
  }).select("id").single();
  if (error) throw new ErroEntrada(500, `Falha ao criar o negócio: ${error.message}`);
  return { deal_id: data.id, contact_id: contato?.contatoId ?? null };
}

/** Negócio alvo: deal_id explícito ou o aberto mais recente do contato. */
async function negocioAlvo(ctx: Ctx, dados: Dados): Promise<{ dealId: string; contatoId: string | null }> {
  const n = blocoNegocio(dados);
  const idExplicito = texto(primeiro(n, "deal_id", "id") ?? primeiro(dados, "deal_id"));
  if (idExplicito && UUID_VALIDO.test(idExplicito)) {
    const { data } = await ctx.admin.from("deals").select("id, contact_id").eq("org_id", ctx.orgId).eq("id", idExplicito).maybeSingle();
    if (!data) throw new ErroEntrada(404, "Negócio não encontrado.");
    return { dealId: data.id, contatoId: data.contact_id };
  }
  const pessoa = lerPessoa(dados);
  const contato = await acharContato(ctx, pessoa);
  if (!contato) throw new ErroEntrada(404, "Contato não encontrado: informe deal_id ou o e-mail, telefone ou Instagram do contato.");
  const dealId = await negocioAbertoDoContato(ctx, contato.id);
  if (!dealId) throw new ErroEntrada(404, "O contato não tem negócio aberto.");
  return { dealId, contatoId: contato.id };
}

async function atualizarNegocio(ctx: Ctx, dados: Dados, statusForcado?: "won" | "lost") {
  const { dealId, contatoId } = await negocioAlvo(ctx, dados);
  const n = blocoNegocio(dados);
  const mudancas: Dados = { updated_at: new Date().toISOString() };
  const status = statusForcado ?? texto(primeiro(n, "status"));
  if (status) {
    if (!["open", "won", "lost"].includes(status)) throw new ErroEntrada(422, 'status deve ser "open", "won" ou "lost".');
    mudancas.status = status;
    if (status === "won") mudancas.probability = 100;
    if (status === "lost") mudancas.probability = 0;
  }
  const valor = numero(primeiro(n, "value", "valor", "amount"));
  if (valor !== null) mudancas.value = valor;
  const titulo = texto(primeiro(n, "title", "titulo"));
  if (titulo) mudancas.title = titulo;
  const nomeEtapa = texto(primeiro(n, "stage", "etapa"));
  const funilAtual = nomeEtapa ? await funilDoNegocio(ctx.admin, dealId) : null;
  // Negócio sem etapa não tem funil: a referência volta a ser o padrão.
  const etapa = await etapaPorNome(ctx, nomeEtapa, funilAtual ?? await funilPadrao(ctx.admin, ctx.orgId), funilAtual !== null);
  if (etapa) mudancas.stage_id = etapa;
  // Dono pelo e-mail do usuário do CRM (o trigger de notificação avisa quem recebeu).
  const donoEmail = texto(primeiro(n, "owner_email", "owner", "responsavel_email", "responsavel"));
  if (donoEmail) {
    const { data: dono } = await ctx.admin.from("profiles").select("id")
      .eq("org_id", ctx.orgId).ilike("email", donoEmail).eq("is_active", true).maybeSingle();
    if (!dono) throw new ErroEntrada(422, `Nenhum usuário ativo com o e-mail ${donoEmail} nesta organização.`);
    mudancas.owner_id = dono.id;
  }

  const { error } = await ctx.admin.from("deals").update(mudancas).eq("id", dealId);
  if (error) throw new ErroEntrada(500, `Falha ao atualizar o negócio: ${error.message}`);
  return { deal_id: dealId, contact_id: contatoId };
}

const TIPOS_ATIVIDADE = new Set(["call", "email", "meeting", "note", "task"]);

async function criarAtividade(ctx: Ctx, dados: Dados, tipoForcado?: string, tituloPadrao?: string, corpoExtra?: string) {
  const contato = await upsertContato(ctx, dados, false, false);
  const a = (primeiro(dados, "activity", "atividade", "appointment", "booking", "meeting", "task") as Dados | undefined) ?? dados;
  const tipo = tipoForcado ?? texto(primeiro(a, "type", "tipo")) ?? "task";
  if (!TIPOS_ATIVIDADE.has(tipo)) throw new ErroEntrada(422, `type deve ser um de: ${[...TIPOS_ATIVIDADE].join(", ")}.`);
  const titulo = texto(primeiro(a, "title", "titulo", "subject", "assunto")) ?? tituloPadrao;
  if (!titulo) throw new ErroEntrada(422, "Informe title da atividade.");
  const corpo = [texto(primeiro(a, "body", "description", "descricao", "notes", "observacao", "text")), corpoExtra]
    .filter(Boolean).join("\n\n") || null;
  // deal_id do corpo só vale se o negócio for desta organização: o insert usa
  // service_role e nada no banco barraria uma atividade apontando para fora.
  const dealExplicito = texto(dados.deal_id);
  let dealId: string | null = null;
  if (dealExplicito && UUID_VALIDO.test(dealExplicito)) {
    const { data: negocio } = await ctx.admin.from("deals").select("id").eq("id", dealExplicito).eq("org_id", ctx.orgId).maybeSingle();
    if (!negocio) throw new ErroEntrada(404, "Negócio não encontrado.");
    dealId = negocio.id;
  } else if (contato) {
    dealId = await negocioAbertoDoContato(ctx, contato.contatoId);
  }

  const { data, error } = await ctx.admin.from("activities").insert({
    org_id: ctx.orgId,
    type: tipo,
    title: titulo,
    body: corpo,
    due_date: texto(primeiro(a, "due_date", "start_time", "startTime", "starts_at", "data_hora", "scheduled_at")),
    contact_id: contato?.contatoId ?? null,
    deal_id: dealId,
  }).select("id").single();
  if (error) throw new ErroEntrada(500, `Falha ao criar a atividade: ${error.message}`);
  return { activity_id: data.id, contact_id: contato?.contatoId ?? null, deal_id: dealId };
}

/**
 * UTM e anúncio do lead no contato, pela função do banco: primeiro toque (contato
 * que já tem utm_campaign não muda nada), merge atômico sem apagar o que já estava
 * em custom_fields e origem trocada só quando era a genérica do canal. Sem anúncio,
 * a origem pedida é a atual, então a função não a troca por outra. Devolve se gravou.
 */
async function registrarOrigemNoContato(ctx: Ctx, contatoId: string, origem: OrigemDoLead): Promise<boolean> {
  let origemDoContato = origem.origem;
  if (!origemDoContato) {
    const { data } = await ctx.admin.from("contacts").select("source").eq("id", contatoId).maybeSingle();
    origemDoContato = texto(data?.source) ?? ctx.origemPadrao;
  }
  const { data: gravou, error } = await ctx.admin.rpc("contato_registra_anuncio", {
    p_org: ctx.orgId, p_contact: contatoId, p_campos: origem.campos, p_origem: origemDoContato,
  });
  // O lead já está no CRM: falhar aqui faria o Subido reenviar um lead que entrou.
  if (error) console.error(`[webhook-inbound] não deu para gravar a origem no contato ${contatoId}: ${error.message}`);
  return gravou === true;
}

/**
 * O negócio herda a origem do CONTATO (a do primeiro toque, não a desta chamada),
 * pela mesma regra: negócio que já tem utm_campaign fica como está.
 */
async function negocioHerdaOrigem(ctx: Ctx, contatoId: string, dealId: string): Promise<void> {
  const { data: contato } = await ctx.admin.from("contacts").select("source, custom_fields").eq("id", contatoId).maybeSingle();
  const campos = camposDeOrigemDe(contato?.custom_fields);
  if (!Object.keys(campos).length) return;
  const { error } = await ctx.admin.rpc("negocio_registra_anuncio", {
    p_org: ctx.orgId, p_deal: dealId, p_campos: campos, p_origem: texto(contato?.source) ?? ctx.origemPadrao,
  });
  if (error) console.error(`[webhook-inbound] não deu para copiar a origem para o negócio ${dealId}: ${error.message}`);
}

// ---------------------------------------------------------------------------
// Ações e eventos aceitos
// ---------------------------------------------------------------------------

type Handler = (ctx: Ctx, dados: Dados) => Promise<Dados>;

const exigirContato = async (ctx: Ctx, dados: Dados) => {
  const r = await upsertContato(ctx, dados, false, true);
  return r!;
};

const HANDLERS: Record<string, Handler> = {
  "ping": async () => ({ pong: true }),

  "contact.upsert": async (ctx, d) => {
    const r = (await upsertContato(ctx, d, true, true))!;
    return { contact_id: r.contatoId, created: r.criado };
  },

  // UTM e anúncio (data.utm, data.ad, utm_* soltos ou em custom_fields) não passam
  // pelo upsert genérico: entram só pela função do banco, no primeiro toque.
  // Contato novo de anúncio sem `source` no corpo nasce com a origem do anúncio.
  "lead.created": async (ctx, d) => {
    // Antes do contato: funil inválido não deixa lead criado pela metade.
    const pipelineId = await funilPedido(ctx, d);
    const origem = origemDoLead(d);
    const ctxDoLead = origem?.origem ? { ...ctx, origemPadrao: origem.origem } : ctx;
    const r = await exigirContato(ctxDoLead, origem ? semCamposDeOrigem(d) : d);
    const primeiroToque = origem ? await registrarOrigemNoContato(ctxDoLead, r.contatoId, origem) : false;
    const titulo = texto(primeiro(blocoNegocio(d), "title", "titulo")) ?? `Lead ${rotuloDaPessoa(r.pessoa) ?? ""}`.trim();
    const dealId = await garantirNegocioAberto(ctx.admin, ctx.orgId, r.contatoId, titulo, { respeitarConfig: false, pipelineId });
    if (dealId) await negocioHerdaOrigem(ctxDoLead, r.contatoId, dealId);
    return { contact_id: r.contatoId, created: r.criado, deal_id: dealId, ...(origem ? { first_touch: primeiroToque } : {}) };
  },

  "deal.create": (ctx, d) => criarNegocio(ctx, d),
  "deal.update": (ctx, d) => atualizarNegocio(ctx, d),
  "deal.won": (ctx, d) => atualizarNegocio(ctx, d, "won"),
  "deal.lost": (ctx, d) => atualizarNegocio(ctx, d, "lost"),

  "activity.create": (ctx, d) => criarAtividade(ctx, d),
  "note.create": (ctx, d) => criarAtividade(ctx, d, "note", "Anotação"),
  "appointment.scheduled": (ctx, d) => criarAtividade(ctx, d, "meeting", "Reunião agendada"),

  "tag.add": async (ctx, d) => {
    const r = await exigirContato(ctx, d);
    const tag = texto(primeiro(d, "tag", "name", "nome"));
    if (!tag) throw new ErroEntrada(422, "Informe tag.");
    await aplicarTag(ctx, r.contatoId, tag);
    return { contact_id: r.contatoId, tag };
  },

  "contract.signed": async (ctx, d) => {
    const r = await exigirContato(ctx, d);
    const documento = (primeiro(d, "envelope", "document", "documento", "contract", "contrato") as Dados | undefined) ?? {};
    const nomeDoc = texto(primeiro(documento, "title", "name", "titulo", "nome"));
    const nota = await criarAtividade(
      ctx, { ...d, title: nomeDoc ? `Contrato assinado: ${nomeDoc}` : undefined }, "note", "Contrato assinado",
      "Assinatura confirmada pela integração.",
    );
    const dealId = await negocioAbertoDoContato(ctx, r.contatoId);
    if (dealId) await ctx.admin.from("deals").update({ status: "won", probability: 100, updated_at: new Date().toISOString() }).eq("id", dealId);
    return { contact_id: r.contatoId, activity_id: nota.activity_id, deal_id: dealId, deal_won: !!dealId };
  },

  // Volta do Fecha+: o cliente abriu ou aceitou a proposta. O negócio vem por
  // data.deal_id (o CRM mandou no pedido) ou pelo contato.
  "proposal.viewed": async (ctx, d) => {
    const { dealId, contatoId } = await negocioAlvo(ctx, d);
    const proposta = (primeiro(d, "proposal", "proposta") as Dados | undefined) ?? {};
    const link = urlDoFechaMaisValida(texto(primeiro(proposta, "public_url", "url", "link")));
    const nota = await criarAtividade(
      ctx, { ...d, deal_id: dealId, title: "Proposta visualizada" }, "note", "Proposta visualizada",
      link ? `O cliente abriu a proposta. Link: ${link}` : "O cliente abriu a proposta.",
    );
    return { deal_id: dealId, contact_id: contatoId, activity_id: nota.activity_id };
  },

  "proposal.accepted": async (ctx, d) => {
    const { dealId, contatoId } = await negocioAlvo(ctx, d);
    const proposta = (primeiro(d, "proposal", "proposta") as Dados | undefined) ?? {};
    const valor = numero(primeiro(proposta, "value", "valor", "amount") ?? primeiro(d, "value", "valor"));
    const nota = await criarAtividade(
      ctx, { ...d, deal_id: dealId, title: "Proposta aceita" }, "note", "Proposta aceita",
      valor !== null ? `O cliente aceitou a proposta. Valor: ${valor}` : "O cliente aceitou a proposta.",
    );
    // Avança uma etapa no funil do negócio, só se ele ainda está aberto e sem
    // cair numa etapa final (o contrato assinado é que ganha, pelo envelope.completed).
    // O update é condicionado à etapa lida: dois aceites juntos não pulam duas.
    const { data: atual } = await ctx.admin.from("deals").select("stage_id, status").eq("id", dealId).maybeSingle();
    const funil = atual?.status === "open" ? await funilDoNegocio(ctx.admin, dealId) : null;
    let proximaEtapa: string | null = null;
    if (funil) {
      const { data: etapas } = await ctx.admin.from("pipeline_stages").select("id, name, order, win_probability").eq("pipeline_id", funil);
      const etapaAtual = (atual?.stage_id as string | null) ?? null;
      const proxima = etapaSeguinte(etapas ?? [], etapaAtual);
      if (proxima) {
        let consulta = ctx.admin.from("deals")
          .update({ stage_id: proxima.id, probability: proxima.win_probability ?? undefined, updated_at: new Date().toISOString() })
          .eq("id", dealId).eq("status", "open");
        consulta = etapaAtual ? consulta.eq("stage_id", etapaAtual) : consulta.is("stage_id", null);
        const { data: movido, error } = await consulta.select("id");
        if (!error && movido?.length) proximaEtapa = proxima.id;
      }
    }
    return { deal_id: dealId, contact_id: contatoId, activity_id: nota.activity_id, moved_to_stage: proximaEtapa };
  },

  "payment.confirmed": async (ctx, d) => {
    const r = await exigirContato(ctx, d);
    const valor = numero(primeiro(d, "amount", "valor", "value"));
    const nota = await criarAtividade(ctx, d, "note", "Pagamento confirmado", valor !== null ? `Valor: ${valor}` : undefined);
    const dealId = await negocioAbertoDoContato(ctx, r.contatoId);
    if (dealId) {
      await ctx.admin.from("deals").update({
        status: "won", probability: 100, ...(valor !== null ? { value: valor } : {}), updated_at: new Date().toISOString(),
      }).eq("id", dealId);
    }
    return { contact_id: r.contatoId, activity_id: nota.activity_id, deal_id: dealId, deal_won: !!dealId };
  },

  "payment.overdue": async (ctx, d) => {
    const r = await exigirContato(ctx, d);
    await aplicarTag(ctx, r.contatoId, "Inadimplente", "#dc2626");
    const nota = await criarAtividade(ctx, d, "note", "Pagamento em atraso");
    return { contact_id: r.contatoId, activity_id: nota.activity_id, tag: "Inadimplente" };
  },

  "nps.submitted": async (ctx, d) => {
    const r = await exigirContato(ctx, d);
    const n = (primeiro(d, "nps", "feedback", "review", "avaliacao") as Dados | undefined) ?? d;
    const nota = numero(primeiro(n, "score", "nota", "score_nps", "rating"));
    if (nota === null) throw new ErroEntrada(422, "Informe score (0 a 10).");
    const comentario = texto(primeiro(n, "comment", "comentario", "texto_feedback", "feedback", "text"));
    const atividade = await criarAtividade(ctx, { ...d, title: `NPS ${nota}` }, "note", undefined, comentario ?? undefined);
    if (nota <= 6) await aplicarTag(ctx, r.contatoId, "Detrator", "#dc2626");
    if (nota >= 9) await aplicarTag(ctx, r.contatoId, "Promotor", "#16a34a");
    return { contact_id: r.contatoId, activity_id: atividade.activity_id, score: nota };
  },
};

/** Nomes que as outras soluções já usam, apontando para a ação do CRM. */
const SINONIMOS: Record<string, string> = {
  "contact.created": "contact.upsert",
  "contact.updated": "contact.upsert",
  "lead.captured": "lead.created",
  "lead.qualified": "lead.created",
  // InstaReply: quem comentou e recebeu a DM entra como lead (identificado por instagram_user).
  "dm.sent": "lead.created",
  "dm.received": "lead.created",
  "deal.created": "deal.create",
  "deal.updated": "deal.update",
  "deal.stage_changed": "deal.update",
  "deal.move": "deal.update",
  "activity.created": "activity.create",
  "task.create": "activity.create",
  "note.created": "note.create",
  "appointment.created": "appointment.scheduled",
  "booking.created": "appointment.scheduled",
  "meeting.scheduled": "appointment.scheduled",
  "proposal.opened": "proposal.viewed",
  "proposal.approved": "proposal.accepted",
  "envelope.completed": "contract.signed",
  "document.signed": "contract.signed",
  "payment.received": "payment.confirmed",
  "transaction.confirmed": "payment.confirmed",
  "invoice.paid": "payment.confirmed",
  "invoice.overdue": "payment.overdue",
  "feedback.received": "nps.submitted",
  "review.created": "nps.submitted",
};

function resolverAcao(nome: string): string | null {
  const n = nome.trim().toLowerCase();
  return HANDLERS[n] ? n : SINONIMOS[n] ?? null;
}

const AVISO_ACOES = `Aceitos: ${[...Object.keys(HANDLERS), ...Object.keys(SINONIMOS)].sort().join(", ")}.`;

// ---------------------------------------------------------------------------

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  const admin = createClient(SUPABASE_URL, SERVICE_KEY);
  const url = new URL(req.url);

  const chave = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim()
    || req.headers.get("x-webhook-token") || req.headers.get("x-api-key") || url.searchParams.get("token") || "";
  if (!chave.startsWith("fcrm_")) return json({ error: "Chave ausente. Envie Authorization: Bearer fcrm_..." }, 401);
  // A chave da API REST (Configurações > API) tem o mesmo prefixo e é o engano mais comum.
  if (chave.startsWith(PREFIXO_CHAVE_API)) return json({ error: "Esta é uma chave da API REST. No webhook de entrada, use a chave criada em Configurações > Integrações > Webhooks." }, 401);

  const { data: registro } = await admin.from("webhook_inbound_keys")
    .select("id, org_id, name, is_active").eq("key_hash", await sha256Hex(chave)).maybeSingle();
  if (!registro || !registro.is_active) return json({ error: "Chave inválida ou revogada." }, 401);

  const raw = await req.text();
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(raw);
  } catch { /* tratado abaixo */ }
  const lido = lerCorpo(parsed);
  const header = req.headers.get("Idempotency-Key") ?? req.headers.get("X-Idempotency-Key");
  await admin.from("webhook_inbound_keys").update({ last_used_at: new Date().toISOString() }).eq("id", registro.id);

  if (!lido.ok) {
    const resposta = { error: lido.erro };
    await admin.from("webhook_inbound_logs").insert({
      org_id: registro.org_id, key_id: registro.id, action: null, status: "failed", http_status: 400,
      response: resposta, error: lido.erro, request: { raw: raw.slice(0, 2000) },
    });
    return json(resposta, 400);
  }

  const ctx: Ctx = { admin, orgId: registro.org_id, origemPadrao: `webhook: ${registro.name}` };

  if (!lido.lista) {
    const r = await processarItem(ctx, registro, lido.itens[0], chaveDoItem(lido.itens[0], header, 0, false));
    return json(r.resposta, r.http);
  }

  // Lista (lote do TypeFlow): um item por vez, cada um com o seu log e a sua
  // chave. Erro num item não derruba os outros; o resumo diz quais falharam.
  const resultados: ResultadoItem[] = [];
  for (const [indice, item] of lido.itens.entries()) {
    resultados.push(await processarItem(ctx, registro, item, chaveDoItem(item, header, indice, true)));
  }
  return json(resumoDoLote(resultados));
});

interface RegistroChave {
  id: string;
  org_id: string;
}

/** Processa um objeto do contrato: reserva a chave, executa a ação e registra o log. */
async function processarItem(ctx: Ctx, registro: RegistroChave, corpo: Dados, idempotencia: string | null): Promise<ResultadoItem> {
  const { admin } = ctx;
  // Linha reservada com a Idempotency-Key: o desfecho atualiza ela em vez de criar outra.
  let reserva: string | null = null;
  const registrar = async (status: ResultadoItem["status"], http: number, acao: string | null, resposta: Dados, erro?: string) => {
    const linha = {
      action: acao, status, http_status: http, response: resposta, error: erro ?? null,
    };
    if (reserva && status !== "duplicate") {
      await admin.from("webhook_inbound_logs").update(linha).eq("id", reserva);
    } else {
      await admin.from("webhook_inbound_logs").insert({
        ...linha, org_id: registro.org_id, key_id: registro.id,
        idempotency_key: status === "duplicate" ? null : idempotencia,
        request: corpo,
      });
    }
    return { status, http, resposta };
  };

  if (idempotencia) {
    // Reserva antes de executar. O índice único só deixa uma chamada reservar a
    // mesma chave; quem chega depois recebe a resposta original (ou 409 se a
    // primeira ainda está rodando).
    const { data: reservada, error: erroReserva } = await admin.from("webhook_inbound_logs").insert({
      org_id: registro.org_id, key_id: registro.id, idempotency_key: idempotencia,
      status: "processing", http_status: 102, request: corpo,
    }).select("id").single();
    if (reservada) {
      reserva = reservada.id;
    } else if (erroReserva?.code === "23505") {
      const { data: anterior } = await admin.from("webhook_inbound_logs").select("status, response")
        .eq("key_id", registro.id).eq("idempotency_key", idempotencia).in("status", ["processing", "success"])
        .limit(1).maybeSingle();
      if (anterior?.status === "success") {
        return await registrar("duplicate", 200, null, { ...(anterior.response as Dados), duplicate: true });
      }
      return { status: "failed", http: 409, resposta: { error: "Esta Idempotency-Key ainda está sendo processada. Tente de novo em instantes." } };
    } else {
      return { status: "failed", http: 500, resposta: { error: `Falha ao registrar a chamada: ${erroReserva?.message}` } };
    }
  }

  const nomeInformado = texto(corpo.action ?? corpo.event ?? corpo.event_type ?? corpo.type);
  const dados = (corpo.data && typeof corpo.data === "object" ? corpo.data : corpo.payload && typeof corpo.payload === "object" ? corpo.payload : corpo) as Dados;
  // Corpo plano sem ação: é a linha de um lead (TypeFlow, formulário, planilha).
  const acao = nomeInformado ? resolverAcao(nomeInformado) : "lead.created";

  if (!acao) {
    const resposta = { error: `Ação ou evento desconhecido: ${nomeInformado}. ${AVISO_ACOES}` };
    return await registrar("failed", 400, nomeInformado, resposta, resposta.error);
  }

  try {
    const resultado = await HANDLERS[acao](ctx, dados);
    return await registrar("success", 200, acao, { ok: true, action: acao, ...resultado });
  } catch (err) {
    const status = err instanceof ErroEntrada ? err.status : 500;
    const mensagem = err instanceof Error ? err.message : "Erro inesperado";
    return await registrar("failed", status, acao, { error: mensagem, action: acao }, mensagem);
  }
}
