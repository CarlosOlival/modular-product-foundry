// Webhook do LiveKit Cloud (recurso 5, etapa 3). O admin cadastra, no projeto
// do LiveKit, a URL desta function; o LiveKit assina cada evento com a API Key
// e o API Secret do projeto, e a assinatura é conferida com o WebhookReceiver
// usando as chaves da organização dona da sala (lidas do Vault pelo nome da
// sala no evento). Sem assinatura válida, nada acontece.
//
// Eventos tratados:
//  room_finished  a sala fechou no LiveKit: status "ended" e pós-reunião.
//  egress_ended   a gravação terminou: o áudio vai para o bucket privado e,
//                 se a sala já encerrou, o pós-reunião roda com a gravação.
import { WebhookReceiver } from "https://esm.sh/livekit-server-sdk@2.19.2";
import { MAXIMO_DO_WEBHOOK_BYTES, nomeDaSalaNoCorpo } from "../_shared/sala.ts";
import { chavesDoLiveKit, clienteAdmin, COLUNAS_PUBLICAS_DA_SALA, dispararPosReuniao, json, type SalaNoServidor } from "../_shared/salaServidor.ts";
import { guardarGravacao, lerAteOTeto, MENSAGEM_DA_GRAVACAO } from "../_shared/gravacao.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  // Teto em bytes antes de ler: pelo Content-Length e, sem ele, pelo fluxo.
  if (Number(req.headers.get("content-length") ?? "0") > MAXIMO_DO_WEBHOOK_BYTES) return json({ error: "Corpo grande demais." }, 413);
  const bytes = await lerAteOTeto(req.body, MAXIMO_DO_WEBHOOK_BYTES);
  if (!bytes) return json({ error: "Corpo grande demais." }, 413);
  const corpo = new TextDecoder().decode(bytes);
  const nome = nomeDaSalaNoCorpo(corpo);
  // Evento de sala que não é do CRM: 200 para o LiveKit não reenviar.
  if (!nome) return json({ ok: true, ignorado: true });

  const admin = clienteAdmin();
  try {
    const { data, error } = await admin.from("meeting_rooms").select(`${COLUNAS_PUBLICAS_DA_SALA}, recording_egress_id`).eq("livekit_room_name", nome).maybeSingle();
    if (error) throw new Error(`sala: ${error.message}`);
    const sala = data as SalaNoServidor | null;
    if (!sala) return json({ ok: true, ignorado: true });
    const chaves = await chavesDoLiveKit(admin, sala.org_id);
    if (!chaves) return json({ error: "Sala sem chaves do LiveKit." }, 401);

    let evento;
    try {
      evento = await new WebhookReceiver(chaves.chave, chaves.segredo).receive(corpo, req.headers.get("authorization") ?? "");
    } catch (e) {
      console.warn(`[meeting-livekit-webhook] assinatura recusada para ${nome}: ${e instanceof Error ? e.message : String(e)}`);
      return json({ error: "Assinatura inválida." }, 401);
    }
    // O nome verificado tem que ser o mesmo que escolheu as chaves.
    const nomeVerificado = evento.room?.name ?? evento.egressInfo?.roomName;
    if (nomeVerificado !== sala.livekit_room_name) return json({ error: "Evento de outra sala." }, 400);
    const agora = new Date().toISOString();

    if (evento.event === "room_finished") {
      if (sala.status !== "ended") {
        const { error: erroFechar } = await admin.from("meeting_rooms")
          .update({ status: "ended", ended_at: agora, guest_token_expires_at: null, transcribing: false, transcribing_at: null, updated_at: agora })
          .eq("id", sala.id).neq("status", "ended");
        if (erroFechar) throw new Error(`encerrar: ${erroFechar.message}`);
        if (sala.appointment_id) await admin.from("appointments").update({ meeting_url: null, updated_at: agora }).eq("id", sala.appointment_id).eq("org_id", sala.org_id);
      }
      // Com gravação em curso, a ata espera o egress_ended trazer o áudio; sem, roda agora.
      if (!sala.recording_egress_id) dispararPosReuniao(sala.id);
      return json({ ok: true });
    }

    if (evento.event === "egress_ended" && evento.egressInfo) {
      const info = evento.egressInfo;
      const r = await guardarGravacao(admin, sala, info, chaves.url);
      const mudanca = r.ok
        ? { recording_path: r.caminho, recording_error: null }
        : { recording_error: MENSAGEM_DA_GRAVACAO[r.motivo] };
      // Só o egress corrente limpa o id; um egress antigo que terminou tarde ainda guarda o arquivo dele.
      const limpaId = !sala.recording_egress_id || sala.recording_egress_id === info.egressId;
      const { error: erroGravacao } = await admin.from("meeting_rooms")
        .update({ ...mudanca, ...(limpaId ? { recording_egress_id: null } : {}), updated_at: agora })
        .eq("id", sala.id);
      if (erroGravacao) throw new Error(`gravação: ${erroGravacao.message}`);
      if (sala.status === "ended" && limpaId) dispararPosReuniao(sala.id);
      return json({ ok: true, recording_path: r.ok ? r.caminho : null });
    }

    return json({ ok: true, ignorado: true });
  } catch (e) {
    console.error(`[meeting-livekit-webhook] ${e instanceof Error ? e.message : String(e)}`);
    return json({ error: "Falha ao processar o evento." }, 500);
  }
});
