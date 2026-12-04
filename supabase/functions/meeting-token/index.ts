// Porta de entrada da sala de reunião do CRM (recurso 5, etapa 2).
//
// Dois tipos de chamada:
//  1. Membro aprovado (Authorization): cria a sala, entra (token do LiveKit com
//     roomAdmin só para o anfitrião), gera ou revoga o convite, admite ou remove
//     um convidado e encerra a sala. As leituras de sala, reunião, negócio e
//     contato usam a SESSÃO de quem chama, então a carteira do vendedor vale
//     aqui como vale na tela; só as escritas usam a service role.
//  2. Convidado (sem conta): manda o token do convite recebido no link /r/:token.
//     O hash é comparado em tempo constante; convite vencido, cancelado ou sala
//     encerrada não entram. Ele recebe um token SEM permissão de publicar nem de
//     assistir (sala de espera) e o anfitrião o admite pela sala.
//
// As chaves do LiveKit ficam no Vault da organização (store-api-key) e nunca
// voltam ao navegador; não há reserva em Deno.env. Chamada sem a sala ligada
// em Configurações > Recursos é recusada para todo mundo.
//
// O link do convidado vai para appointments.meeting_url (é o que o lembrete e o
// "Entrar" da agenda usam). É o único lugar onde o token fica em claro, pelo
// tempo da validade, e só quem já vê a reunião o lê; o servidor o grava e o
// limpa ao revogar ou encerrar.
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { AccessToken, RoomServiceClient } from "https://esm.sh/livekit-server-sdk@2.19.2";
import { usuarioAprovado } from "../_shared/usuario.ts";
import { UUID_VALIDO } from "../_shared/entradaPessoa.ts";
import { urlPublicaWss } from "../_shared/urlPublica.ts";
import { dispararPosReuniao, servicoDeEgress } from "../_shared/salaServidor.ts";
import {
  conviteValido, formatoDeConvite, gerarConvite, hashConvite, identidadeConvidado, identidadeMembro, MAXIMO_NA_ESPERA, membroPodeEntrar,
  MENSAGEM_RECUSA, metadataParticipante, moduloSalaLigado, nomeDaSala, nomeDeConvidado, PERMISSOES_ADMITIDO, permissoesDoToken,
  type StatusSala, statusAoEntrar, TTL_TOKEN_SEGUNDOS, validadeDoConvite,
} from "../_shared/sala.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const SERVICOS = { url: "livekit_url", chave: "livekit_api_key", segredo: "livekit_api_secret" } as const;
const TITULO_MAXIMO = 200;
const CHAVE_REPETIDA = "23505";
const COLUNAS_PUBLICAS = "id, org_id, appointment_id, deal_id, contact_id, host_user_id, title, livekit_room_name, status, guest_token_expires_at, recording_enabled, recording_path, recording_started_at, recording_error, transcribing, transcribing_at, briefing_md, ata, wrapup_at, wrapup_activity_id, started_at, ended_at, created_at";
const COLUNAS_DA_SALA = `${COLUNAS_PUBLICAS}, guest_token_hash, recording_egress_id`;

type Sala = {
  id: string; org_id: string; appointment_id: string | null; deal_id: string | null; contact_id: string | null;
  host_user_id: string; title: string; livekit_room_name: string; status: StatusSala;
  guest_token_hash: string | null; guest_token_expires_at: string | null; recording_enabled: boolean;
  recording_path: string | null; recording_egress_id: string | null; recording_started_at: string | null; recording_error: string | null; transcribing: boolean; transcribing_at: string | null;
  briefing_md: string | null; ata: unknown; wrapup_at: string | null; wrapup_activity_id: string | null;
  started_at: string | null; ended_at: string | null; created_at: string;
};

/** O que volta ao navegador: nunca o hash do convite nem o id do egress. */
function salaPublica(s: Sala) {
  const { guest_token_hash: _hash, recording_egress_id: _egress, ...resto } = s;
  return { ...resto, tem_convite: !!s.guest_token_hash && !!s.guest_token_expires_at };
}

type Corpo = {
  acao?: unknown; room_id?: unknown; guest_token?: unknown; name?: unknown; identity?: unknown;
  appointment_id?: unknown; deal_id?: unknown; contact_id?: unknown; title?: unknown;
};

const uuidOuNulo = (v: unknown) => (typeof v === "string" && UUID_VALIDO.test(v) ? v : null);
const texto = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
/** Identidade de participante do LiveKit vinda do navegador: só o alfabeto que nós mesmos geramos. */
const identidadeValida = (v: unknown) => (typeof v === "string" && /^(guest|user)-[A-Za-z0-9-]{1,64}$/.test(v) ? v : null);

type Cliente = SupabaseClient;
type Acesso = { userId: string; orgId: string; ehAdmin: boolean };

class ErroDoServidor extends Error {}

async function chavesDoLiveKit(admin: Cliente, orgId: string) {
  const [u, k, s] = await Promise.all([
    admin.rpc("get_org_api_key", { _org_id: orgId, _service: SERVICOS.url }),
    admin.rpc("get_org_api_key", { _org_id: orgId, _service: SERVICOS.chave }),
    admin.rpc("get_org_api_key", { _org_id: orgId, _service: SERVICOS.segredo }),
  ]);
  const falha = u.error ?? k.error ?? s.error;
  if (falha) throw new ErroDoServidor(`chaves do LiveKit: ${falha.message}`);
  const url = urlPublicaWss(u.data as string | null);
  const chave = typeof k.data === "string" ? k.data.trim() : "";
  const segredo = typeof s.data === "string" ? s.data.trim() : "";
  if (!url || !chave || !segredo) return null;
  return { url, chave, segredo };
}

type Chaves = NonNullable<Awaited<ReturnType<typeof chavesDoLiveKit>>>;

async function tokenDoLiveKit(chaves: Chaves, sala: Sala, identity: string, name: string, papel: "anfitriao" | "membro" | "convidado") {
  const at = new AccessToken(chaves.chave, chaves.segredo, {
    identity, name, ttl: TTL_TOKEN_SEGUNDOS, metadata: metadataParticipante(papel === "convidado"),
  });
  at.addGrant({ roomJoin: true, room: sala.livekit_room_name, ...permissoesDoToken(papel) });
  return await at.toJwt();
}

/** O RoomServiceClient fala https com o mesmo host do wss. */
const servicoDeSalas = (c: Chaves) => new RoomServiceClient(c.url.replace(/^wss:/, "https:"), c.chave, c.segredo);

async function moduloLigado(admin: Cliente, orgId: string): Promise<boolean> {
  const { data, error } = await admin.from("organizations").select("modulos").eq("id", orgId).maybeSingle();
  if (error) throw new ErroDoServidor(`módulos da organização: ${error.message}`);
  return moduloSalaLigado((data as { modulos?: unknown } | null)?.modulos);
}

async function nomeDoPerfil(admin: Cliente, userId: string): Promise<string> {
  const { data, error } = await admin.from("profiles").select("full_name").eq("id", userId).maybeSingle();
  if (error) console.warn(`[meeting-token] nome do perfil ${userId}: ${error.message}`);
  const nome = (data as { full_name?: string | null } | null)?.full_name?.trim();
  return nome || "Anfitrião";
}

/** Base do link do convidado: o endereço registrado do app; na prévia, a origem de quem chamou. */
async function baseDoApp(admin: Cliente, req: Request): Promise<string | null> {
  const { data } = await admin.rpc("app_url");
  if (typeof data === "string" && data) return data.replace(/\/$/, "");
  const origem = req.headers.get("Origin") ?? "";
  try {
    const u = new URL(origem);
    return u.protocol === "https:" || u.protocol === "http:" ? u.origin : null;
  } catch {
    return null;
  }
}

const linkDoConvidado = (base: string | null, token: string) => (base ? `${base}/r/${token}` : null);

/** Grava (ou limpa) o link do convidado na reunião da agenda. */
async function gravarLinkNaReuniao(admin: Cliente, sala: Sala, link: string | null) {
  if (!sala.appointment_id) return;
  const { error } = await admin.from("appointments").update({ meeting_url: link, updated_at: new Date().toISOString() }).eq("id", sala.appointment_id).eq("org_id", sala.org_id);
  if (error) throw new ErroDoServidor(`meeting_url da reunião: ${error.message}`);
}

/** Gera o convite, grava só o hash e devolve o token em claro (uma vez). Sala encerrada não ganha convite. */
async function emitirConvite(admin: Cliente, sala: Sala, fimPrevisto: string | null): Promise<{ token: string; expira: string }> {
  const token = gerarConvite();
  const expira = validadeDoConvite(fimPrevisto).toISOString();
  const { data, error } = await admin.from("meeting_rooms")
    .update({ guest_token_hash: await hashConvite(token), guest_token_expires_at: expira, updated_at: new Date().toISOString() })
    .eq("id", sala.id).neq("status", "ended").select("id");
  if (error) throw new ErroDoServidor(`convite: ${error.message}`);
  if (!data?.length) throw new ErroDoServidor("convite: a sala foi encerrada enquanto o convite era gerado");
  return { token, expira };
}

async function fimDaReuniao(sessao: Cliente, appointmentId: string | null): Promise<string | null> {
  if (!appointmentId) return null;
  const { data } = await sessao.from("appointments").select("ends_at").eq("id", appointmentId).maybeSingle();
  return (data as { ends_at?: string } | null)?.ends_at ?? null;
}

// ------------------------------------------------------------------ convidado
async function entradaDeConvidado(admin: Cliente, corpo: Corpo) {
  if (!formatoDeConvite(corpo.guest_token)) return json({ error: MENSAGEM_RECUSA.invalido }, 404);
  const hash = await hashConvite(corpo.guest_token);
  const { data, error } = await admin.from("meeting_rooms").select(COLUNAS_DA_SALA).eq("guest_token_hash", hash).maybeSingle();
  if (error) throw new ErroDoServidor(`sala pelo convite: ${error.message}`);
  const sala = data as Sala | null;
  if (!sala) return json({ error: MENSAGEM_RECUSA.invalido }, 404);
  const decisao = conviteValido({ hashGuardado: sala.guest_token_hash, hashRecebido: hash, expiraEm: sala.guest_token_expires_at, status: sala.status });
  if (!decisao.ok) return json({ error: MENSAGEM_RECUSA[decisao.motivo], motivo: decisao.motivo }, 403);
  if (!(await moduloLigado(admin, sala.org_id))) return json({ error: "A sala de reunião está desligada nesta conta." }, 403);

  // O convidado vê o mínimo: título, horário, status e com quem é a reunião. Nada de ids.
  const anfitriao = await nomeDoPerfil(admin, sala.host_user_id);
  const inicio = sala.appointment_id
    ? ((await admin.from("appointments").select("starts_at").eq("id", sala.appointment_id).maybeSingle()).data as { starts_at?: string } | null)?.starts_at ?? null
    : null;
  const info = { title: sala.title, status: sala.status, starts_at: inicio, host_name: anfitriao };

  // Sem nome é só a tela de entrada perguntando "essa reunião existe?".
  if (corpo.name === undefined) return json({ sala: info });

  const nome = nomeDeConvidado(corpo.name);
  if (!nome) return json({ error: "Informe seu nome (2 a 80 caracteres)." }, 400);
  const chaves = await chavesDoLiveKit(admin, sala.org_id);
  if (!chaves) return json({ error: "A sala ainda não foi configurada por quem marcou a reunião." }, 409);

  // Um link vazado não lota a sala de espera: acima do teto, o anfitrião precisa admitir alguém antes.
  try {
    const presentes = await servicoDeSalas(chaves).listParticipants(sala.livekit_room_name);
    const esperando = presentes.filter((p) => p.identity.startsWith("guest-") && metadataParticipante(true) === p.metadata).length;
    if (esperando >= MAXIMO_NA_ESPERA) return json({ error: "A sala de espera está cheia. Tente de novo em instantes." }, 429);
  } catch (e) {
    // Sala ainda não existe no LiveKit (ninguém entrou): não há fila para contar.
    if (!(e instanceof Error && /not found|404/i.test(e.message))) console.warn(`[meeting-token] fila de espera: ${e instanceof Error ? e.message : String(e)}`);
  }

  const identity = identidadeConvidado();
  const token = await tokenDoLiveKit(chaves, sala, identity, nome, "convidado");
  if (sala.status === "scheduled") {
    const { error: erroStatus } = await admin.from("meeting_rooms").update({ status: "lobby", updated_at: new Date().toISOString() }).eq("id", sala.id).eq("status", "scheduled");
    if (erroStatus) console.warn(`[meeting-token] status lobby: ${erroStatus.message}`);
  }
  return json({ token, livekit_url: chaves.url, room_name: sala.livekit_room_name, identity, participant_name: nome, is_host: false, sala: info });
}

// --------------------------------------------------------------------- membro
async function criarSala(admin: Cliente, sessao: Cliente, acesso: Acesso, corpo: Corpo, req: Request) {
  const appointmentId = uuidOuNulo(corpo.appointment_id);
  let dealId = uuidOuNulo(corpo.deal_id);
  let contactId = uuidOuNulo(corpo.contact_id);
  let titulo = texto(corpo.title, TITULO_MAXIMO);
  let fimPrevisto: string | null = null;

  // Cada vínculo é lido com a sessão de quem chama: fora da organização ou da carteira, não existe.
  if (appointmentId) {
    const { data, error } = await sessao.from("appointments").select("id, title, deal_id, contact_id, ends_at").eq("id", appointmentId).maybeSingle();
    if (error) throw new ErroDoServidor(`reunião: ${error.message}`);
    const r = data as { title: string; deal_id: string | null; contact_id: string | null; ends_at: string } | null;
    if (!r) return json({ error: "Reunião não encontrada." }, 404);
    titulo = titulo || r.title;
    dealId = dealId ?? r.deal_id;
    contactId = contactId ?? r.contact_id;
    fimPrevisto = r.ends_at;
  }
  if (dealId) {
    const { data, error } = await sessao.from("deals").select("id, title, contact_id").eq("id", dealId).maybeSingle();
    if (error) throw new ErroDoServidor(`negócio: ${error.message}`);
    const d = data as { title: string; contact_id: string | null } | null;
    if (!d) return json({ error: "Negócio não encontrado." }, 404);
    titulo = titulo || `Reunião: ${d.title}`.slice(0, TITULO_MAXIMO);
    contactId = contactId ?? d.contact_id;
  }
  if (contactId) {
    const { data, error } = await sessao.from("contacts").select("id").eq("id", contactId).maybeSingle();
    if (error) throw new ErroDoServidor(`contato: ${error.message}`);
    if (!data) return json({ error: "Contato não encontrado." }, 404);
  }

  const id = crypto.randomUUID();
  const { data, error } = await admin.from("meeting_rooms").insert({
    id, org_id: acesso.orgId, appointment_id: appointmentId, deal_id: dealId, contact_id: contactId, host_user_id: acesso.userId,
    title: titulo || "Reunião", livekit_room_name: nomeDaSala(id),
  }).select(COLUNAS_DA_SALA).single();
  if (error?.code === CHAVE_REPETIDA) {
    // Dois cliques ou duas abas: devolve a sala aberta que já existe (índices parciais da migration 20261028040000).
    const filtro = appointmentId ? { coluna: "appointment_id", valor: appointmentId } : { coluna: "deal_id", valor: dealId! };
    const { data: existente } = await sessao.from("meeting_rooms").select(COLUNAS_PUBLICAS).eq(filtro.coluna, filtro.valor).neq("status", "ended").limit(1).maybeSingle();
    return json({ error: "Esta reunião já tem uma sala do CRM.", sala: existente ? { ...(existente as Omit<Sala, "guest_token_hash" | "recording_egress_id">), tem_convite: !!(existente as Sala).guest_token_expires_at } : null }, 409);
  }
  if (error || !data) throw new ErroDoServidor(`criar sala: ${error?.message}`);
  const sala = data as Sala;
  const convite = await emitirConvite(admin, sala, fimPrevisto);
  await gravarLinkNaReuniao(admin, sala, linkDoConvidado(await baseDoApp(admin, req), convite.token));
  return json({ sala: { ...salaPublica(sala), tem_convite: true, guest_token_expires_at: convite.expira }, guest_token: convite.token });
}

async function acaoNaSala(admin: Cliente, sessao: Cliente, acesso: Acesso, corpo: Corpo, req: Request) {
  const roomId = uuidOuNulo(corpo.room_id);
  if (!roomId) return json({ error: "Informe room_id." }, 400);
  // Pela sessão: só a sala que a pessoa enxerga (organização e carteira). O hash vem depois, pela service role.
  const { data: visivel, error: erroVisivel } = await sessao.from("meeting_rooms").select("id").eq("id", roomId).maybeSingle();
  if (erroVisivel) throw new ErroDoServidor(`sala: ${erroVisivel.message}`);
  if (!visivel) return json({ error: "Sala não encontrada." }, 404);
  const { data, error } = await admin.from("meeting_rooms").select(COLUNAS_DA_SALA).eq("id", roomId).eq("org_id", acesso.orgId).maybeSingle();
  if (error) throw new ErroDoServidor(`sala: ${error.message}`);
  const sala = data as Sala | null;
  if (!sala) return json({ error: "Sala não encontrada." }, 404);
  const ehAnfitriao = sala.host_user_id === acesso.userId;
  const podeGerir = ehAnfitriao || acesso.ehAdmin;
  const acao = typeof corpo.acao === "string" ? corpo.acao : "entrar";
  const agora = new Date().toISOString();

  if (acao === "entrar") {
    if (!membroPodeEntrar(sala.status)) return json({ error: MENSAGEM_RECUSA.encerrada }, 409);
    const chaves = await chavesDoLiveKit(admin, acesso.orgId);
    if (!chaves) return json({ error: "Sala de reunião não configurada. Em Configurações > Integrações, preencha a URL, a API Key e o API Secret do LiveKit." }, 400);
    const nome = await nomeDoPerfil(admin, acesso.userId);
    const identity = identidadeMembro(acesso.userId);
    const token = await tokenDoLiveKit(chaves, sala, identity, nome, ehAnfitriao ? "anfitriao" : "membro");
    const novoStatus = statusAoEntrar(sala.status, ehAnfitriao);
    if (novoStatus !== sala.status) {
      const { error: erroStatus } = await admin.from("meeting_rooms").update({ status: novoStatus, started_at: sala.started_at ?? agora, updated_at: agora }).eq("id", sala.id).neq("status", "ended");
      if (erroStatus) throw new ErroDoServidor(`status da sala: ${erroStatus.message}`);
    }
    return json({ token, livekit_url: chaves.url, room_name: sala.livekit_room_name, identity, participant_name: nome, is_host: ehAnfitriao, sala: salaPublica({ ...sala, status: novoStatus }) });
  }

  if (!podeGerir) return json({ error: "Só o anfitrião ou um administrador faz isso." }, 403);

  if (acao === "novo_convite") {
    if (sala.status === "ended") return json({ error: MENSAGEM_RECUSA.encerrada }, 409);
    const convite = await emitirConvite(admin, sala, await fimDaReuniao(sessao, sala.appointment_id));
    await gravarLinkNaReuniao(admin, sala, linkDoConvidado(await baseDoApp(admin, req), convite.token));
    return json({ guest_token: convite.token, guest_token_expires_at: convite.expira });
  }

  if (acao === "revogar_convite") {
    // O hash fica e a validade some: quem tentar o link antigo lê "cancelado pelo anfitrião".
    const { error: erroRevogar } = await admin.from("meeting_rooms").update({ guest_token_expires_at: null, updated_at: agora }).eq("id", sala.id);
    if (erroRevogar) throw new ErroDoServidor(`revogar: ${erroRevogar.message}`);
    await gravarLinkNaReuniao(admin, sala, null);
    return json({ ok: true });
  }

  if (acao === "encerrar") {
    if (sala.status === "ended") return json({ error: MENSAGEM_RECUSA.encerrada }, 409);
    const { data: fechada, error: erroFechar } = await admin.from("meeting_rooms")
      .update({ status: "ended", ended_at: agora, guest_token_expires_at: null, transcribing: false, transcribing_at: null, updated_at: agora })
      .eq("id", sala.id).neq("status", "ended").select("id");
    if (erroFechar) throw new ErroDoServidor(`encerrar: ${erroFechar.message}`);
    if (!fechada?.length) return json({ error: MENSAGEM_RECUSA.encerrada }, 409);
    await gravarLinkNaReuniao(admin, sala, null);
    // Derruba a sala no LiveKit e para a gravação. O status já fecha a porta para
    // token novo; se o LiveKit não respondeu, quem está dentro continua até sair, e o anfitrião fica sabendo.
    let aviso: string | null = null;
    const chaves = await chavesDoLiveKit(admin, acesso.orgId);
    if (chaves) {
      if (sala.recording_egress_id) {
        // Parar o Egress faz o LiveKit mandar egress_ended com o arquivo; o webhook guarda o áudio e gera a ata.
        await servicoDeEgress(chaves).stopEgress(sala.recording_egress_id).catch((e: unknown) => console.warn(`[meeting-token] stopEgress: ${e instanceof Error ? e.message : String(e)}`));
      }
      await servicoDeSalas(chaves).deleteRoom(sala.livekit_room_name).catch((e: unknown) => {
        console.warn(`[meeting-token] deleteRoom: ${e instanceof Error ? e.message : String(e)}`);
        aviso = "A sala foi encerrada no CRM, mas o LiveKit não confirmou a desconexão de quem ainda estava dentro.";
      });
    }
    // Sem gravação em curso, a ata sai agora; com gravação, espera o áudio chegar pelo webhook.
    if (!sala.recording_egress_id) dispararPosReuniao(sala.id);
    return json({ ok: true, aviso, ata_em_andamento: !sala.recording_egress_id });
  }

  // admitir e remover mexem num participante da sala ao vivo: só o anfitrião.
  if (acao === "admitir" || acao === "remover") {
    if (!ehAnfitriao) return json({ error: "Só o anfitrião admite ou remove participantes." }, 403);
    if (sala.status === "ended") return json({ error: MENSAGEM_RECUSA.encerrada }, 409);
    const identity = identidadeValida(corpo.identity);
    if (!identity) return json({ error: "Informe identity." }, 400);
    const chaves = await chavesDoLiveKit(admin, acesso.orgId);
    if (!chaves) return json({ error: "Sala de reunião não configurada." }, 400);
    try {
      const servico = servicoDeSalas(chaves);
      if (acao === "admitir") await servico.updateParticipant(sala.livekit_room_name, identity, metadataParticipante(false), { ...PERMISSOES_ADMITIDO });
      else await servico.removeParticipant(sala.livekit_room_name, identity);
    } catch (e) {
      console.error(`[meeting-token] ${acao}: ${e instanceof Error ? e.message : String(e)}`);
      return json({ error: acao === "admitir" ? "Não deu para admitir: a pessoa ainda está na sala?" : "Não deu para remover a pessoa." }, 502);
    }
    return json({ ok: true });
  }

  return json({ error: "Ação desconhecida." }, 400);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  let corpo: Corpo;
  try {
    corpo = await req.json() as Corpo;
  } catch {
    return json({ error: "Corpo inválido: envie JSON." }, 400);
  }
  if (!corpo || typeof corpo !== "object") return json({ error: "Corpo inválido: envie JSON." }, 400);

  try {
    if (corpo.guest_token !== undefined) return await entradaDeConvidado(admin, corpo);

    const acesso = await usuarioAprovado(req, admin);
    if (!acesso.ok) return json({ error: acesso.erro }, acesso.status);
    if (!(await moduloLigado(admin, acesso.orgId))) return json({ error: "A sala de reunião está desligada. Ligue em Configurações > Recursos." }, 403);

    // Leituras com a sessão de quem chama: o RLS (organização e carteira) vale como na tela.
    const sessao = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
      auth: { persistSession: false },
    });
    if (corpo.acao === "criar") return await criarSala(admin, sessao, acesso, corpo, req);
    return await acaoNaSala(admin, sessao, acesso, corpo, req);
  } catch (e) {
    console.error(`[meeting-token] ${e instanceof Error ? e.message : String(e)}`);
    return json({ error: "Não deu para completar a ação. Tente de novo." }, 500);
  }
});
