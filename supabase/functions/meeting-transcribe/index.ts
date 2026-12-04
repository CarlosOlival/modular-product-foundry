// Transcrição ao vivo da sala (recurso 5, etapa 3): WebSocket entre o
// navegador do ANFITRIÃO e o Deepgram, passando por aqui. A chave do Deepgram
// nunca sai do servidor; só o anfitrião abre a transcrição (o áudio dos outros
// chega misturado pela sala); cada trecho final é gravado pelo servidor em
// meeting_transcripts, nunca pelo navegador.
//
// O token de sessão vem no subprotocolo do WebSocket ("crm-token", <jwt>), e
// não na URL, para não ficar em log de acesso. Uma sessão por sala: a segunda
// é recusada enquanto a primeira bate o coração (transcribing_at); se a
// function morrer sem fechar, o batimento para e a transcrição conta como
// desligada em um minuto. Só áudio (frames binários) segue para o Deepgram.
import {
  BATIMENTO_MS, DEEPGRAM_URL, DURACAO_MAXIMA_DA_TRANSCRICAO_MS, lerMensagemDeepgram, MAXIMO_DO_FRAME_BYTES, MAXIMO_PENDENTES_BYTES,
  PROTOCOLO_TRANSCRICAO, rotuloDoFalante, TEMPO_DE_CONEXAO_MS, transcricaoAtiva,
} from "../_shared/sala.ts";
import { acessoASala, chaveDoDeepgram, chavesDoLiveKit, clienteAdmin, corsHeaders, json, marcarSalaNoLiveKit, uuidOuNulo } from "../_shared/salaServidor.ts";

/** Lê o jwt do subprotocolo e monta um Request com Authorization para o acesso de sempre. */
function requestComToken(req: Request): Request | null {
  const protocolos = (req.headers.get("sec-websocket-protocol") ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  const i = protocolos.indexOf(PROTOCOLO_TRANSCRICAO);
  const token = i >= 0 ? protocolos[i + 1] : null;
  if (!token) return null;
  const headers = new Headers(req.headers);
  headers.set("Authorization", `Bearer ${token}`);
  return new Request(req.url, { method: req.method, headers });
}

const tamanho = (dado: unknown): number =>
  dado instanceof ArrayBuffer ? dado.byteLength : dado instanceof Blob ? dado.size : ArrayBuffer.isView(dado) ? dado.byteLength : 0;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.headers.get("upgrade")?.toLowerCase() !== "websocket") return json({ error: "Esta rota só aceita WebSocket." }, 426);

  const roomId = uuidOuNulo(new URL(req.url).searchParams.get("room_id"));
  const autenticado = requestComToken(req);
  if (!autenticado) return json({ error: "Não autorizado" }, 401);

  const admin = clienteAdmin();
  try {
    const acesso = await acessoASala(autenticado, admin, roomId, { exigirAnfitriao: true });
    if (!acesso.ok) return json({ error: acesso.erro }, acesso.status);
    const { sala } = acesso;
    if (sala.status === "ended") return json({ error: "Esta reunião já foi encerrada." }, 409);
    if (transcricaoAtiva(sala.transcribing, sala.transcribing_at)) return json({ error: "Já há uma transcrição aberta para esta sala (outra aba?). Feche a outra antes." }, 409);
    // Tudo que pode falhar é resolvido ANTES do upgrade: depois, só há o socket para responder.
    const chave = await chaveDoDeepgram(admin, acesso.orgId);
    if (!chave) return json({ error: "Transcrição não configurada: cadastre a chave do Deepgram em Configurações > Integrações > Sala de reunião." }, 400);
    const chaves = await chavesDoLiveKit(admin, acesso.orgId);

    // Marca a sessão como única antes de abrir: outra chamada concorrente lê o batimento e para no 409 acima.
    const agora = new Date().toISOString();
    const { data: marcada, error: erroMarcar } = await admin.from("meeting_rooms")
      .update({ transcribing: true, transcribing_at: agora, updated_at: agora }).eq("id", sala.id).neq("status", "ended").select("id");
    if (erroMarcar) throw new Error(`marcar transcrição: ${erroMarcar.message}`);
    if (!marcada?.length) return json({ error: "Esta reunião já foi encerrada." }, 409);

    const { socket: cliente, response } = Deno.upgradeWebSocket(req, { protocol: PROTOCOLO_TRANSCRICAO });
    let upstream: WebSocket | null = null;
    const pendentes: (ArrayBufferLike | Blob)[] = [];
    let bytesPendentes = 0;
    let encerrado = false;
    let batimento: ReturnType<typeof setInterval> | undefined;
    let prazoDeConexao: ReturnType<typeof setTimeout> | undefined;
    let prazoMaximo: ReturnType<typeof setTimeout> | undefined;

    const encerrar = (motivo: string) => {
      if (encerrado) return;
      encerrado = true;
      clearInterval(batimento);
      clearTimeout(prazoDeConexao);
      clearTimeout(prazoMaximo);
      try { upstream?.close(); } catch { /* já fechado */ }
      try { if (cliente.readyState === WebSocket.OPEN) cliente.close(1000, motivo); } catch { /* já fechado */ }
      void (async () => {
        const quando = new Date().toISOString();
        const { error } = await admin.from("meeting_rooms").update({ transcribing: false, transcribing_at: null, updated_at: quando }).eq("id", sala.id);
        if (error) console.warn(`[meeting-transcribe] desligar: ${error.message}`);
        if (chaves) await marcarSalaNoLiveKit(chaves, sala.livekit_room_name, { transcrevendo: false });
      })();
    };

    const gravarTrecho = async (texto: string, falante: number | null) => {
      // Sala encerrada no meio: o trecho não entra e a sessão fecha.
      const { data, error } = await admin.from("meeting_rooms").select("status").eq("id", sala.id).maybeSingle();
      if (error || (data as { status?: string } | null)?.status !== "live") { encerrar("reunião encerrada"); return; }
      const { error: erroInsert } = await admin.from("meeting_transcripts").insert({
        org_id: sala.org_id, meeting_room_id: sala.id, participant_identity: falante === null ? null : `speaker-${falante}`,
        participant_name: rotuloDoFalante(falante), text: texto, is_final: true,
      });
      if (erroInsert) console.error(`[meeting-transcribe] trecho não gravado: ${erroInsert.message}`);
    };

    cliente.onopen = () => {
      upstream = new WebSocket(DEEPGRAM_URL, ["token", chave]);
      upstream.binaryType = "arraybuffer";
      prazoDeConexao = setTimeout(() => { if (upstream?.readyState !== WebSocket.OPEN) encerrar("transcrição não conectou"); }, TEMPO_DE_CONEXAO_MS);
      prazoMaximo = setTimeout(() => encerrar("tempo máximo da transcrição"), DURACAO_MAXIMA_DA_TRANSCRICAO_MS);
      batimento = setInterval(async () => {
        const quando = new Date().toISOString();
        const { data, error } = await admin.from("meeting_rooms").update({ transcribing_at: quando, updated_at: quando })
          .eq("id", sala.id).eq("status", "live").eq("transcribing", true).select("id");
        if (error) console.warn(`[meeting-transcribe] batimento: ${error.message}`);
        else if (!data?.length) encerrar("reunião encerrada");
      }, BATIMENTO_MS);
      upstream.onopen = () => {
        clearTimeout(prazoDeConexao);
        for (const parte of pendentes.splice(0)) {
          try { upstream!.send(parte as never); } catch { /* conexão fechou no meio */ }
        }
        bytesPendentes = 0;
        if (chaves) void marcarSalaNoLiveKit(chaves, sala.livekit_room_name, { transcrevendo: true });
      };
      upstream.onmessage = (e) => {
        const trecho = lerMensagemDeepgram(e.data);
        if (!trecho) return;
        if (trecho.final) void gravarTrecho(trecho.texto, trecho.falante);
        // O navegador recebe só o que mostra: texto, se é final e o rótulo de quem falou.
        if (cliente.readyState === WebSocket.OPEN) cliente.send(JSON.stringify({ texto: trecho.texto, final: trecho.final, falante: rotuloDoFalante(trecho.falante) }));
      };
      upstream.onerror = () => { console.error(`[meeting-transcribe] Deepgram caiu na sala ${sala.id}`); encerrar("transcrição indisponível"); };
      upstream.onclose = () => encerrar("transcrição fechada");
    };
    cliente.onmessage = (e) => {
      // Só áudio: texto vindo do navegador não vira comando para o Deepgram.
      if (typeof e.data === "string") return;
      const bytes = tamanho(e.data);
      if (bytes > MAXIMO_DO_FRAME_BYTES) { encerrar("pacote de áudio grande demais"); return; }
      if (upstream && upstream.readyState === WebSocket.OPEN) {
        upstream.send(e.data);
        return;
      }
      bytesPendentes += bytes;
      if (bytesPendentes > MAXIMO_PENDENTES_BYTES) { encerrar("transcrição não conectou a tempo"); return; }
      pendentes.push(e.data);
    };
    cliente.onclose = () => encerrar("navegador fechou");
    cliente.onerror = () => encerrar("erro no navegador");
    return response;
  } catch (e) {
    console.error(`[meeting-transcribe] ${e instanceof Error ? e.message : String(e)}`);
    return json({ error: "Não deu para abrir a transcrição. Tente de novo." }, 500);
  }
});
