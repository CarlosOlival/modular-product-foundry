// O que as functions da sala de reunião compartilham no servidor: leitura da
// sala com a sessão de quem chama (RLS: organização e carteira), chaves do
// LiveKit pelo Vault da organização e os clientes do LiveKit. Nada aqui
// devolve chave ao navegador.
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { EgressClient, RoomServiceClient } from "https://esm.sh/livekit-server-sdk@2.19.2";
import { usuarioAprovado } from "./usuario.ts";
import { UUID_VALIDO } from "./entradaPessoa.ts";
import { urlPublicaWss } from "./urlPublica.ts";
import { moduloSalaLigado, type StatusSala } from "./sala.ts";

export const SERVICOS_LIVEKIT = { url: "livekit_url", chave: "livekit_api_key", segredo: "livekit_api_secret" } as const;
export const SERVICO_DEEPGRAM = "deepgram_api_key";

/** Colunas da sala que o navegador pode receber (o hash do convite fica fora). */
export const COLUNAS_PUBLICAS_DA_SALA = "id, org_id, appointment_id, deal_id, contact_id, host_user_id, title, livekit_room_name, status, guest_token_expires_at, recording_enabled, recording_path, recording_started_at, recording_error, transcribing, transcribing_at, briefing_md, ata, wrapup_at, wrapup_activity_id, started_at, ended_at, created_at, updated_at";

export interface SalaNoServidor {
  id: string; org_id: string; appointment_id: string | null; deal_id: string | null; contact_id: string | null;
  host_user_id: string; title: string; livekit_room_name: string; status: StatusSala;
  guest_token_hash?: string | null; guest_token_expires_at: string | null;
  recording_enabled: boolean; recording_path: string | null; recording_egress_id?: string | null; recording_started_at: string | null; recording_error: string | null;
  transcribing: boolean; transcribing_at: string | null; briefing_md: string | null; ata: unknown; wrapup_at: string | null; wrapup_activity_id: string | null;
  started_at: string | null; ended_at: string | null; created_at: string; updated_at: string;
}

export class ErroDoServidor extends Error {}

export const uuidOuNulo = (v: unknown) => (typeof v === "string" && UUID_VALIDO.test(v) ? v : null);

export function clienteAdmin(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
}

/** Cliente com a sessão de quem chama: o RLS vale como na tela. */
export function clienteDaSessao(authorization: string): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
}

export async function moduloLigado(admin: SupabaseClient, orgId: string): Promise<boolean> {
  const { data, error } = await admin.from("organizations").select("modulos").eq("id", orgId).maybeSingle();
  if (error) throw new ErroDoServidor(`módulos da organização: ${error.message}`);
  return moduloSalaLigado((data as { modulos?: unknown } | null)?.modulos);
}

export interface ChavesLiveKit { url: string; chave: string; segredo: string }

export async function chavesDoLiveKit(admin: SupabaseClient, orgId: string): Promise<ChavesLiveKit | null> {
  const [u, k, s] = await Promise.all([
    admin.rpc("get_org_api_key", { _org_id: orgId, _service: SERVICOS_LIVEKIT.url }),
    admin.rpc("get_org_api_key", { _org_id: orgId, _service: SERVICOS_LIVEKIT.chave }),
    admin.rpc("get_org_api_key", { _org_id: orgId, _service: SERVICOS_LIVEKIT.segredo }),
  ]);
  const falha = u.error ?? k.error ?? s.error;
  if (falha) throw new ErroDoServidor(`chaves do LiveKit: ${falha.message}`);
  const url = urlPublicaWss(u.data as string | null);
  const chave = typeof k.data === "string" ? k.data.trim() : "";
  const segredo = typeof s.data === "string" ? s.data.trim() : "";
  if (!url || !chave || !segredo) return null;
  return { url, chave, segredo };
}

export async function chaveDoDeepgram(admin: SupabaseClient, orgId: string): Promise<string | null> {
  const { data, error } = await admin.rpc("get_org_api_key", { _org_id: orgId, _service: SERVICO_DEEPGRAM });
  if (error) throw new ErroDoServidor(`chave do Deepgram: ${error.message}`);
  return typeof data === "string" && data.trim() ? data.trim() : null;
}

/** Os clientes do LiveKit falam https com o mesmo host do wss. */
const hostHttp = (c: ChavesLiveKit) => c.url.replace(/^wss:/, "https:");
export const servicoDeSalas = (c: ChavesLiveKit) => new RoomServiceClient(hostHttp(c), c.chave, c.segredo);
export const servicoDeEgress = (c: ChavesLiveKit) => new EgressClient(hostHttp(c), c.chave, c.segredo);

export type AcessoASala =
  | { ok: true; sala: SalaNoServidor; userId: string; orgId: string; ehAdmin: boolean; ehAnfitriao: boolean; sessao: SupabaseClient }
  | { ok: false; status: number; erro: string };

/**
 * Membro aprovado + sala que ele enxerga pela própria sessão (organização e
 * carteira) + módulo ligado. A linha completa (com colunas do servidor) vem
 * pela service role depois de provada a visibilidade.
 */
export async function acessoASala(req: Request, admin: SupabaseClient, roomId: string | null, opcoes: { exigirAnfitriao?: boolean } = {}): Promise<AcessoASala> {
  if (!roomId) return { ok: false, status: 400, erro: "Informe room_id." };
  const acesso = await usuarioAprovado(req, admin);
  if (!acesso.ok) return { ok: false, status: acesso.status, erro: acesso.erro };
  if (!(await moduloLigado(admin, acesso.orgId))) return { ok: false, status: 403, erro: "A sala de reunião está desligada. Ligue em Configurações > Recursos." };
  const sessao = clienteDaSessao(req.headers.get("Authorization") ?? "");
  const { data: visivel, error: erroVisivel } = await sessao.from("meeting_rooms").select("id").eq("id", roomId).maybeSingle();
  if (erroVisivel) throw new ErroDoServidor(`sala: ${erroVisivel.message}`);
  if (!visivel) return { ok: false, status: 404, erro: "Sala não encontrada." };
  const { data, error } = await admin.from("meeting_rooms").select(`${COLUNAS_PUBLICAS_DA_SALA}, recording_egress_id`).eq("id", roomId).eq("org_id", acesso.orgId).maybeSingle();
  if (error) throw new ErroDoServidor(`sala: ${error.message}`);
  const sala = data as SalaNoServidor | null;
  if (!sala) return { ok: false, status: 404, erro: "Sala não encontrada." };
  const ehAnfitriao = sala.host_user_id === acesso.userId;
  if (opcoes.exigirAnfitriao && !ehAnfitriao) return { ok: false, status: 403, erro: "Só o anfitrião faz isso." };
  return { ok: true, sala, userId: acesso.userId, orgId: acesso.orgId, ehAdmin: acesso.ehAdmin, ehAnfitriao, sessao };
}

/**
 * Atualiza a metadata da sala no LiveKit (aviso de gravação e transcrição para
 * todos). Devolve se conseguiu: quem liga a gravação precisa saber que o aviso
 * apareceu. Lê e escreve logo em seguida para não perder a outra flag.
 */
export async function marcarSalaNoLiveKit(chaves: ChavesLiveKit, roomName: string, mudanca: { gravando?: boolean; transcrevendo?: boolean }): Promise<boolean> {
  const { metadataDaSala } = await import("./sala.ts");
  try {
    const servico = servicoDeSalas(chaves);
    const salas = await servico.listRooms([roomName]);
    const atual = salas[0]?.metadata ?? null;
    await servico.updateRoomMetadata(roomName, metadataDaSala(atual, mudanca));
    return true;
  } catch (e) {
    console.warn(`[sala] metadata do LiveKit: ${e instanceof Error ? e.message : String(e)}`);
    return false;
  }
}

/** Dispara o pós-reunião sem segurar a resposta (o runtime mantém a promessa viva). */
export function dispararPosReuniao(roomId: string): void {
  const url = `${Deno.env.get("SUPABASE_URL")}/functions/v1/meeting-wrapup`;
  const promessa = fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
    body: JSON.stringify({ room_id: roomId }),
  }).then(async (r) => {
    if (!r.ok) console.error(`[sala] meeting-wrapup respondeu ${r.status}: ${(await r.text()).slice(0, 300)}`);
  }).catch((e) => console.error(`[sala] meeting-wrapup: ${e instanceof Error ? e.message : String(e)}`));
  const runtime = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
  if (runtime?.waitUntil) runtime.waitUntil(promessa);
}

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
