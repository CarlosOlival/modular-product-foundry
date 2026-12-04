// Gravação da sala (recurso 5, etapa 3): só o anfitrião liga e desliga.
// É Room Composite Egress SÓ DE ÁUDIO (OGG): o que a ata precisa, num tamanho
// que cabe no bucket pela function. O arquivo chega pelo webhook do LiveKit
// (egress_ended) ou, como reserva, ao parar; vai para o bucket privado
// meeting-recordings no prefixo da organização. Todo mundo na sala vê o aviso
// "Esta reunião está sendo gravada" pela metadata da sala no LiveKit: se o
// aviso não puder ser gravado, a gravação não começa (consentimento primeiro).
import { EncodedFileOutput, EncodedFileType } from "https://esm.sh/livekit-server-sdk@2.19.2";
import { acessoASala, chavesDoLiveKit, clienteAdmin, corsHeaders, ErroDoServidor, json, marcarSalaNoLiveKit, servicoDeEgress, uuidOuNulo } from "../_shared/salaServidor.ts";
import { guardarGravacao, MENSAGEM_DA_GRAVACAO } from "../_shared/gravacao.ts";

/** Erro do LiveKit que diz que o egress não existe mais (já parou, expirou): aí o id pode ser limpo. */
const EGRESS_JA_ACABOU = /not found|already|complete|ended|aborted|failed|404/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);

  const admin = clienteAdmin();
  let corpo: { room_id?: unknown; acao?: unknown };
  try {
    corpo = await req.json();
  } catch {
    return json({ error: "Corpo inválido: envie JSON." }, 400);
  }

  try {
    const acesso = await acessoASala(req, admin, uuidOuNulo(corpo.room_id), { exigirAnfitriao: true });
    if (!acesso.ok) return json({ error: acesso.erro }, acesso.status);
    const { sala } = acesso;
    const chaves = await chavesDoLiveKit(admin, acesso.orgId);
    if (!chaves) return json({ error: "Sala de reunião não configurada." }, 400);
    const egress = servicoDeEgress(chaves);
    const agora = new Date().toISOString();

    if (corpo.acao === "iniciar") {
      if (sala.status !== "live") return json({ error: "A gravação só começa com a reunião ao vivo." }, 409);
      if (sala.recording_egress_id) return json({ ok: true, ja_gravando: true });
      let egressId: string;
      try {
        const info = await egress.startRoomCompositeEgress(
          sala.livekit_room_name,
          new EncodedFileOutput({ fileType: EncodedFileType.OGG, filepath: `${sala.id}-{time}.ogg` }),
          { audioOnly: true },
        );
        egressId = info.egressId;
      } catch (e) {
        console.error(`[meeting-recording] iniciar: ${e instanceof Error ? e.message : String(e)}`);
        return json({ error: "O LiveKit não iniciou a gravação. A gravação (Egress) exige plano pago no LiveKit Cloud; a reunião segue sem ela." }, 502);
      }
      const { data, error } = await admin.from("meeting_rooms")
        .update({ recording_egress_id: egressId, recording_enabled: true, recording_started_at: agora, recording_error: null, updated_at: agora })
        .eq("id", sala.id).is("recording_egress_id", null).select("id");
      if (error) throw new ErroDoServidor(`gravação: ${error.message}`);
      if (!data?.length) {
        // Dois cliques: a segunda gravação não fica órfã.
        await egress.stopEgress(egressId).catch(() => {});
        return json({ ok: true, ja_gravando: true });
      }
      // Sem o aviso visível para todos, não se grava.
      const avisou = await marcarSalaNoLiveKit(chaves, sala.livekit_room_name, { gravando: true });
      if (!avisou) {
        await egress.stopEgress(egressId).catch(() => {});
        await admin.from("meeting_rooms").update({ recording_egress_id: null, recording_started_at: null, updated_at: new Date().toISOString() }).eq("id", sala.id);
        return json({ error: "Não deu para mostrar o aviso de gravação aos participantes; a gravação não começou." }, 502);
      }
      return json({ ok: true, egress_id: egressId });
    }

    if (corpo.acao === "parar") {
      if (!sala.recording_egress_id) return json({ ok: true, sem_gravacao: true });
      let caminho: string | null = null;
      let erroDaGravacao: string | null = null;
      try {
        const info = await egress.stopEgress(sala.recording_egress_id);
        const r = await guardarGravacao(admin, sala, info, chaves.url);
        if (r.ok) caminho = r.caminho;
        // Sem arquivo ainda não é erro: o egress_ended do webhook traz o arquivo pronto.
        else if (r.motivo !== "sem_arquivo") erroDaGravacao = MENSAGEM_DA_GRAVACAO[r.motivo];
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (!EGRESS_JA_ACABOU.test(msg)) {
          // Falha de rede: o egress pode continuar; o id fica e o anfitrião tenta de novo.
          console.error(`[meeting-recording] parar: ${msg}`);
          return json({ error: "O LiveKit não confirmou que parou de gravar. Tente de novo em instantes." }, 502);
        }
        console.warn(`[meeting-recording] parar: egress já tinha acabado (${msg})`);
      }
      const { error } = await admin.from("meeting_rooms")
        .update({ recording_egress_id: null, ...(caminho ? { recording_path: caminho } : {}), ...(erroDaGravacao ? { recording_error: erroDaGravacao } : {}), updated_at: agora })
        .eq("id", sala.id);
      if (error) throw new ErroDoServidor(`gravação: ${error.message}`);
      await marcarSalaNoLiveKit(chaves, sala.livekit_room_name, { gravando: false });
      return json({ ok: true, recording_path: caminho, aviso: erroDaGravacao });
    }

    return json({ error: "Ação desconhecida: use iniciar ou parar." }, 400);
  } catch (e) {
    console.error(`[meeting-recording] ${e instanceof Error ? e.message : String(e)}`);
    return json({ error: "Não deu para completar a ação. Tente de novo." }, 500);
  }
});
