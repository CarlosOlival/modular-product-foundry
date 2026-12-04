import { useEffect, useState } from "react";
import { useIsSpeaking, useParticipants, useRoomContext, useTracks, VideoTrack } from "@livekit/components-react";
import { type Participant, RoomEvent, Track } from "livekit-client";
import { Hand, Mic, MicOff, Pin, PinOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { aguardandoNaMetadata, colunasDaGrade, inicialDoNome } from "@/lib/sala";

/** Mensagem que viaja pelo canal de dados do LiveKit quando alguém levanta a mão. Quem levantou é o remetente do pacote, nunca um campo do corpo. */
export interface MensagemDeMao {
  type: "hand_raise";
  raised: boolean;
}

function Tile({ participant, fixado, aoFixar, grande, maoLevantada }: {
  participant: Participant; fixado: boolean; aoFixar: () => void; grande?: boolean; maoLevantada: boolean;
}) {
  const falando = useIsSpeaking(participant);
  const tracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: true }], { onlySubscribed: false })
    .filter((t) => t.participant.identity === participant.identity);
  const camera = tracks.find((t) => t.source === Track.Source.Camera);
  const nome = participant.name || participant.identity;

  return (
    <div
      className={cn("group relative aspect-video overflow-hidden rounded-xl", falando && "ring-2", fixado && "ring-2")}
      style={{ background: "var(--via-navy-deep)", ["--tw-ring-color" as string]: fixado ? "var(--via-accent)" : "var(--via-success)" }}
      data-testid={`tile-${participant.identity}`}
    >
      {camera?.publication?.track ? (
        <VideoTrack trackRef={camera as Parameters<typeof VideoTrack>[0]["trackRef"]} className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center">
          <div className={cn("flex items-center justify-center rounded-full font-medium", grande ? "h-24 w-24 text-4xl" : "h-16 w-16 text-2xl")}
            style={{ background: "var(--via-navy-40)", color: "var(--via-text-inverse)" }}>
            {inicialDoNome(participant.name, participant.identity)}
          </div>
        </div>
      )}

      {maoLevantada && (
        <div className="absolute right-2 top-2 rounded-full p-1.5" style={{ background: "var(--via-warning-bg)", color: "var(--via-warning-text)" }} title="Mão levantada">
          <Hand className="h-4 w-4" strokeWidth={1.5} aria-label="Mão levantada" />
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/70 to-transparent px-3 py-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {participant.isMicrophoneEnabled
            ? <Mic className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} style={{ color: "var(--via-success)" }} aria-label="Microfone ligado" />
            : <MicOff className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} style={{ color: "var(--via-danger)" }} aria-label="Microfone desligado" />}
          <span className="truncate text-xs font-medium text-white">{nome}</span>
          {aguardandoNaMetadata(participant.metadata) && <span className="truncate text-xs text-white/70">· aguardando</span>}
        </div>
        <button type="button" onClick={(e) => { e.stopPropagation(); aoFixar(); }}
          className="text-white/70 opacity-0 transition-opacity hover:text-white group-hover:opacity-100 focus:opacity-100"
          aria-label={fixado ? "Desafixar" : "Fixar"} title={fixado ? "Desafixar" : "Fixar"}>
          {fixado ? <PinOff className="h-3.5 w-3.5" strokeWidth={1.5} /> : <Pin className="h-3.5 w-3.5" strokeWidth={1.5} />}
        </button>
      </div>
    </div>
  );
}

/**
 * Grade de vídeo da sala (portada do VideoGrid do BriefBot): fixa alguém,
 * destaca o compartilhamento de tela e mostra a mão levantada que chega pelo
 * canal de dados. Convidado na sala de espera não publica nada, então aparece
 * só como avatar com "aguardando".
 */
export function GradeDeVideo() {
  const participantes = useParticipants();
  const room = useRoomContext();
  const [fixado, setFixado] = useState<string | null>(null);
  const [maos, setMaos] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const aoReceber = (payload: Uint8Array, remetente?: Participant) => {
      if (!remetente) return;
      try {
        const msg = JSON.parse(new TextDecoder().decode(payload)) as Partial<MensagemDeMao>;
        if (msg.type === "hand_raise") {
          setMaos((prev) => ({ ...prev, [remetente.identity]: msg.raised === true }));
        }
      } catch {
        // Mensagem de outro formato: não é nossa.
      }
    };
    room.on(RoomEvent.DataReceived, aoReceber);
    return () => { room.off(RoomEvent.DataReceived, aoReceber); };
  }, [room]);

  const telas = useTracks([{ source: Track.Source.ScreenShare, withPlaceholder: false }]);
  const temTela = telas.length > 0;
  const emDestaque = fixado ? participantes.find((p) => p.identity === fixado) ?? null : null;
  const alternarFixado = (identity: string) => setFixado((atual) => (atual === identity ? null : identity));

  if (emDestaque || temTela) {
    const faixa = emDestaque ? participantes.filter((p) => p.identity !== emDestaque.identity) : participantes;
    return (
      <div className="flex flex-1 flex-col gap-2 p-2">
        <div className="flex-1 overflow-hidden rounded-xl">
          {temTela && !emDestaque
            ? <VideoTrack trackRef={telas[0] as Parameters<typeof VideoTrack>[0]["trackRef"]} className="h-full w-full rounded-xl bg-black object-contain" />
            : emDestaque && <Tile participant={emDestaque} fixado aoFixar={() => alternarFixado(emDestaque.identity)} grande maoLevantada={!!maos[emDestaque.identity]} />}
        </div>
        <div className="flex h-[120px] shrink-0 gap-2 overflow-x-auto">
          {faixa.map((p) => (
            <div key={p.identity} className="w-[180px] flex-shrink-0">
              <Tile participant={p} fixado={false} aoFixar={() => alternarFixado(p.identity)} maoLevantada={!!maos[p.identity]} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={cn("grid flex-1 auto-rows-fr gap-2 p-2", colunasDaGrade(participantes.length))}>
      {participantes.map((p) => (
        <Tile key={p.identity} participant={p} fixado={fixado === p.identity} aoFixar={() => alternarFixado(p.identity)} maoLevantada={!!maos[p.identity]} />
      ))}
    </div>
  );
}
