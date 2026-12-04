import { useParticipants } from "@livekit/components-react";
import { Mic, MicOff, UserCheck, UserX, Users, Video, VideoOff } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { aguardandoNaMetadata, ehConvidado, inicialDoNome } from "@/lib/sala";

/**
 * Painel de participantes (portado do BriefBot) com a sala de espera: o
 * convidado entra sem publicar nem assistir e aparece aqui como "aguardando";
 * o anfitrião admite ou remove. Quem não é anfitrião só vê a lista.
 */
export function ListaDeParticipantes({ ehAnfitriao, aoAdmitir, aoRemover, ocupado }: {
  ehAnfitriao: boolean;
  aoAdmitir?: (identity: string) => void;
  aoRemover?: (identity: string) => void;
  ocupado?: boolean;
}) {
  const participantes = useParticipants();

  return (
    <aside className="flex h-full w-[300px] flex-col border-l" style={{ borderColor: "var(--via-border)", background: "var(--via-surface)" }} data-testid="sala-participantes">
      <div className="flex items-center gap-2 border-b p-3" style={{ borderColor: "var(--via-border)" }}>
        <Users className="h-4 w-4" strokeWidth={1.5} aria-hidden />
        <span className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>Participantes ({participantes.length})</span>
      </div>
      <ul className="flex-1 space-y-1 overflow-y-auto p-2">
        {participantes.map((p) => {
          const aguardando = aguardandoNaMetadata(p.metadata);
          const convidado = ehConvidado(p.identity);
          return (
            <li key={p.identity} className="flex items-center justify-between gap-2 rounded-lg px-2 py-2" data-testid={`participante-${p.identity}`}>
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-medium"
                  style={{ background: "var(--via-blue-soft)", color: "var(--via-navy)" }}>
                  {inicialDoNome(p.name, p.identity)}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm" style={{ color: "var(--via-text-primary)" }}>{p.name || p.identity}{p.isLocal ? " (você)" : ""}</p>
                  <div className="flex gap-1">
                    {convidado && <Badge variant="outline" className="px-1 py-0 text-[10px]">Convidado</Badge>}
                    {aguardando && <Badge className="px-1 py-0 text-[10px]" style={{ background: "var(--via-warning-bg)", color: "var(--via-warning-text)" }}>Aguardando</Badge>}
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {ehAnfitriao && convidado && aguardando && aoAdmitir && (
                  <Button size="sm" variant="outline" className="h-7 gap-1 px-2 text-xs" disabled={ocupado} onClick={() => aoAdmitir(p.identity)} data-testid={`admitir-${p.identity}`}>
                    <UserCheck className="h-3.5 w-3.5" strokeWidth={1.5} /> Admitir
                  </Button>
                )}
                {ehAnfitriao && !p.isLocal && aoRemover && (
                  <Button size="icon" variant="ghost" className="h-7 w-7" disabled={ocupado} onClick={() => aoRemover(p.identity)} aria-label={`Remover ${p.name || "participante"}`} title="Remover da sala">
                    <UserX className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </Button>
                )}
                {!aguardando && (
                  <>
                    {p.isMicrophoneEnabled
                      ? <Mic className="h-3.5 w-3.5" strokeWidth={1.5} style={{ color: "var(--via-text-muted)" }} aria-label="Microfone ligado" />
                      : <MicOff className="h-3.5 w-3.5" strokeWidth={1.5} style={{ color: "var(--via-danger)" }} aria-label="Microfone desligado" />}
                    {p.isCameraEnabled
                      ? <Video className="h-3.5 w-3.5" strokeWidth={1.5} style={{ color: "var(--via-text-muted)" }} aria-label="Câmera ligada" />
                      : <VideoOff className="h-3.5 w-3.5" strokeWidth={1.5} style={{ color: "var(--via-danger)" }} aria-label="Câmera desligada" />}
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
