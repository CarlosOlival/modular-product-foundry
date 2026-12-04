import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Video, VideoOff } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface EscolhaDeMidia {
  camera: boolean;
  microfone: boolean;
}

/**
 * Prévia da câmera antes de entrar (portada do LobbyView do BriefBot). A pessoa
 * confere imagem e som e decide com o que entra; a escolha vai para a sala.
 * Sem permissão ou sem dispositivo, a prévia fica vazia e a sala ainda abre.
 */
export function PreviaDaCamera({ escolha, onChange }: { escolha: EscolhaDeMidia; onChange: (e: EscolhaDeMidia) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [semDispositivo, setSemDispositivo] = useState(false);

  useEffect(() => {
    let atual: MediaStream | null = null;
    let cancelado = false;
    navigator.mediaDevices?.getUserMedia({ video: true, audio: true })
      .then((s) => {
        if (cancelado) { s.getTracks().forEach((t) => t.stop()); return; }
        atual = s;
        setStream(s);
        if (videoRef.current) videoRef.current.srcObject = s;
      })
      .catch(() => { if (!cancelado) setSemDispositivo(true); });
    return () => {
      cancelado = true;
      atual?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    stream?.getVideoTracks().forEach((t) => { t.enabled = escolha.camera; });
    stream?.getAudioTracks().forEach((t) => { t.enabled = escolha.microfone; });
  }, [stream, escolha]);

  return (
    <div className="space-y-3">
      <div className="relative aspect-video w-full overflow-hidden rounded-xl" style={{ background: "var(--via-navy-deep)" }}>
        <video ref={videoRef} autoPlay playsInline muted className={`h-full w-full object-cover ${escolha.camera && stream ? "" : "hidden"}`} />
        {(!escolha.camera || !stream) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center">
            <VideoOff className="h-10 w-10" strokeWidth={1.5} style={{ color: "var(--via-text-inverse)" }} aria-hidden />
            <p className="text-xs" style={{ color: "var(--via-text-inverse)" }}>
              {semDispositivo ? "Sem câmera ou sem permissão do navegador. Dá para entrar só com áudio." : escolha.camera ? "Pedindo acesso à câmera…" : "Câmera desligada"}
            </p>
          </div>
        )}
      </div>
      <div className="flex justify-center gap-2">
        <Button type="button" variant={escolha.microfone ? "secondary" : "destructive"} size="icon" onClick={() => onChange({ ...escolha, microfone: !escolha.microfone })}
          aria-label={escolha.microfone ? "Desligar microfone" : "Ligar microfone"} aria-pressed={escolha.microfone} data-testid="previa-microfone">
          {escolha.microfone ? <Mic className="h-5 w-5" strokeWidth={1.5} /> : <MicOff className="h-5 w-5" strokeWidth={1.5} />}
        </Button>
        <Button type="button" variant={escolha.camera ? "secondary" : "destructive"} size="icon" onClick={() => onChange({ ...escolha, camera: !escolha.camera })}
          aria-label={escolha.camera ? "Desligar câmera" : "Ligar câmera"} aria-pressed={escolha.camera} data-testid="previa-camera">
          {escolha.camera ? <Video className="h-5 w-5" strokeWidth={1.5} /> : <VideoOff className="h-5 w-5" strokeWidth={1.5} />}
        </Button>
      </div>
    </div>
  );
}
