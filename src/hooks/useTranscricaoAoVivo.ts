import { useCallback, useEffect, useRef, useState } from "react";
import { useTracks } from "@livekit/components-react";
import { Track } from "livekit-client";
import { supabase } from "@/integrations/supabase/client";
import { PROTOCOLO_TRANSCRICAO } from "@/lib/sala";

const INTERVALO_DE_ENVIO_MS = 250;
const TIPO_DE_AUDIO = "audio/webm;codecs=opus";

export interface Parcial { texto: string; falante: string }

/**
 * Transcrição ao vivo, só no navegador do anfitrião: mistura o áudio de todos
 * os microfones da sala (o dele e os que chegam pelo LiveKit) e manda em
 * pedaços para a function meeting-transcribe, que fala com o Deepgram e grava
 * os trechos finais. A chave do Deepgram nunca passa por aqui; o token de
 * sessão vai no subprotocolo do WebSocket, não na URL.
 */
export function useTranscricaoAoVivo(roomId: string, podeTranscrever: boolean) {
  const [ligada, setLigada] = useState(false);
  const [parcial, setParcial] = useState<Parcial | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const contextoRef = useRef<AudioContext | null>(null);
  const destinoRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const fontesRef = useRef<Map<string, MediaStreamAudioSourceNode>>(new Map());
  const gravadorRef = useRef<MediaRecorder | null>(null);
  // Entre o clique e o onopen, outro clique não abre uma segunda conexão.
  const conectandoRef = useRef(false);
  const microfones = useTracks([Track.Source.Microphone], { onlySubscribed: true });

  // Cada microfone novo na sala entra na mistura; quem sai, sai da mistura.
  useEffect(() => {
    const contexto = contextoRef.current;
    const destino = destinoRef.current;
    if (!ligada || !contexto || !destino) return;
    const vivos = new Set<string>();
    for (const ref of microfones) {
      const faixa = ref.publication?.track?.mediaStreamTrack;
      if (!faixa) continue;
      vivos.add(faixa.id);
      if (!fontesRef.current.has(faixa.id)) {
        const fonte = contexto.createMediaStreamSource(new MediaStream([faixa]));
        fonte.connect(destino);
        fontesRef.current.set(faixa.id, fonte);
      }
    }
    for (const [id, fonte] of fontesRef.current) {
      if (!vivos.has(id)) { fonte.disconnect(); fontesRef.current.delete(id); }
    }
  }, [ligada, microfones]);

  const desligar = useCallback(() => {
    if (gravadorRef.current && gravadorRef.current.state !== "inactive") gravadorRef.current.stop();
    gravadorRef.current = null;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) wsRef.current.close();
    wsRef.current = null;
    for (const fonte of fontesRef.current.values()) fonte.disconnect();
    fontesRef.current.clear();
    contextoRef.current?.close().catch(() => {});
    contextoRef.current = null;
    destinoRef.current = null;
    conectandoRef.current = false;
    setLigada(false);
    setParcial(null);
  }, []);

  const ligar = useCallback(async () => {
    if (!podeTranscrever || ligada || conectandoRef.current) return;
    conectandoRef.current = true;
    setErro(null);
    const { data } = await supabase.auth.getSession();
    const jwt = data.session?.access_token;
    if (!jwt) { conectandoRef.current = false; setErro("Sessão expirada. Recarregue a página."); return; }
    if (!window.MediaRecorder || !MediaRecorder.isTypeSupported(TIPO_DE_AUDIO)) { conectandoRef.current = false; setErro("Este navegador não grava áudio no formato da transcrição."); return; }

    const base = (import.meta.env.VITE_SUPABASE_URL as string).replace(/^http/, "ws");
    const ws = new WebSocket(`${base}/functions/v1/meeting-transcribe?room_id=${encodeURIComponent(roomId)}`, [PROTOCOLO_TRANSCRICAO, jwt]);
    wsRef.current = ws;
    ws.onopen = () => {
      const contexto = new AudioContext();
      const destino = contexto.createMediaStreamDestination();
      contextoRef.current = contexto;
      destinoRef.current = destino;
      const gravador = new MediaRecorder(destino.stream, { mimeType: TIPO_DE_AUDIO });
      gravadorRef.current = gravador;
      gravador.ondataavailable = (e) => { if (e.data.size > 0 && ws.readyState === WebSocket.OPEN) ws.send(e.data); };
      gravador.start(INTERVALO_DE_ENVIO_MS);
      setLigada(true);
    };
    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(String(e.data)) as { texto?: string; final?: boolean; falante?: string };
        if (!msg.texto) return;
        setParcial(msg.final ? null : { texto: msg.texto, falante: msg.falante ?? "" });
      } catch {
        // Mensagem fora do formato: ignora.
      }
    };
    ws.onerror = () => { setErro("A transcrição caiu. Confira a chave do Deepgram em Integrações e ligue de novo."); desligar(); };
    ws.onclose = (ev) => {
      // O servidor fecha com o motivo; antes de abrir (1006 sem onopen) costuma ser recusa: outra aba, chave faltando, encerrada.
      if (ev.code === 1011) setErro("A transcrição caiu do lado do servidor. Ligue de novo.");
      else if (ev.reason) setErro(`Transcrição desligada: ${ev.reason}.`);
      else if (!gravadorRef.current) setErro("O servidor recusou a transcrição: confira a chave do Deepgram em Integrações e se não há outra aba transcrevendo.");
      desligar();
    };
  }, [podeTranscrever, ligada, roomId, desligar]);

  useEffect(() => () => desligar(), [desligar]);

  return { ligada, parcial, erro, ligar, desligar };
}
