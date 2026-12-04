import { useState } from "react";
import { useLocalParticipant, useParticipants, useRoomContext } from "@livekit/components-react";
import type { LucideIcon } from "lucide-react";
import {
  Captions, CaptionsOff, Check, Circle, Hand, Link2, Loader2, Maximize, Mic, MicOff, Minimize, Monitor, MonitorOff, PhoneOff, Compass, Square, Users, Video, VideoOff,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { MensagemDeMao } from "@/components/sala/GradeDeVideo";

function Controle({ onClick, icon: Icon, rotulo, destrutivo, destaque, desabilitado, testId }: {
  onClick: () => void; icon: LucideIcon; rotulo: string; destrutivo?: boolean; destaque?: boolean; desabilitado?: boolean; testId?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant={destrutivo ? "destructive" : destaque ? "default" : "secondary"} size="icon" className="h-10 w-10 rounded-full"
          onClick={onClick} disabled={desabilitado} aria-label={rotulo} data-testid={testId}>
          <Icon className="h-5 w-5" strokeWidth={1.5} />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{rotulo}</TooltipContent>
    </Tooltip>
  );
}

/**
 * Barra de controles da sala (portada do MeetingControls do BriefBot, sem
 * gravação e transcrição, que chegam na etapa 3). Encerrar é só do anfitrião e
 * passa pelo servidor; sair só desconecta quem clicou.
 */
export interface RegistroDaSala {
  /** Só o anfitrião liga e desliga a transcrição e a gravação. */
  transcrevendo: boolean;
  aoAlternarTranscricao?: () => void;
  gravando: boolean;
  aoAlternarGravacao?: () => void;
  gravacaoOcupada?: boolean;
  /** Painel do coach (só com o módulo ligado). */
  mostrarCoach?: boolean;
  aoAlternarCoach?: () => void;
}

export function ControlesDaSala({ ehAnfitriao, aoSair, aoEncerrar, encerrando, mostrarParticipantes, aoAlternarParticipantes, mostrarTranscricao, aoAlternarPainelDeTranscricao, registro, linkDoConvidado, podeFalar }: {
  ehAnfitriao: boolean;
  aoSair: () => void;
  aoEncerrar?: () => void;
  encerrando?: boolean;
  mostrarParticipantes: boolean;
  aoAlternarParticipantes: () => void;
  mostrarTranscricao: boolean;
  aoAlternarPainelDeTranscricao: () => void;
  registro?: RegistroDaSala;
  /** Link público do convidado, quando o anfitrião o tem em mãos nesta sessão. */
  linkDoConvidado?: string | null;
  /** Convidado na sala de espera ainda não publica: os controles de mídia ficam desligados. */
  podeFalar: boolean;
}) {
  const { localParticipant } = useLocalParticipant();
  const room = useRoomContext();
  const participantes = useParticipants();
  const [telaCheia, setTelaCheia] = useState(false);
  const [maoLevantada, setMaoLevantada] = useState(false);
  const [copiado, setCopiado] = useState(false);

  const micLigado = localParticipant.isMicrophoneEnabled;
  const camLigada = localParticipant.isCameraEnabled;
  const compartilhando = localParticipant.isScreenShareEnabled;

  const alternarTelaCheia = async () => {
    try {
      if (!document.fullscreenElement) { await document.documentElement.requestFullscreen(); setTelaCheia(true); }
      else { await document.exitFullscreen(); setTelaCheia(false); }
    } catch {
      // Navegador sem tela cheia: o botão simplesmente não faz nada.
    }
  };

  const alternarMao = () => {
    const nova = !maoLevantada;
    setMaoLevantada(nova);
    const msg: MensagemDeMao = { type: "hand_raise", raised: nova };
    localParticipant.publishData(new TextEncoder().encode(JSON.stringify(msg)), { reliable: true }).catch(() => {});
  };

  const copiarLink = async () => {
    if (!linkDoConvidado) return;
    await navigator.clipboard.writeText(linkDoConvidado);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  };

  const sair = () => { room.disconnect(); aoSair(); };

  return (
    <div className="flex items-center justify-between gap-3 border-t px-4 py-3" style={{ borderColor: "var(--via-border)", background: "var(--via-surface)" }} data-testid="sala-controles">
      <span className="w-[100px] text-xs" style={{ color: "var(--via-text-muted)" }}>
        {participantes.length} na sala
      </span>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <Controle onClick={() => localParticipant.setMicrophoneEnabled(!micLigado)} icon={micLigado ? Mic : MicOff}
          rotulo={micLigado ? "Desligar microfone" : "Ligar microfone"} destrutivo={!micLigado} desabilitado={!podeFalar} testId="controle-microfone" />
        <Controle onClick={() => localParticipant.setCameraEnabled(!camLigada)} icon={camLigada ? Video : VideoOff}
          rotulo={camLigada ? "Desligar câmera" : "Ligar câmera"} destrutivo={!camLigada} desabilitado={!podeFalar} testId="controle-camera" />
        <Controle onClick={() => localParticipant.setScreenShareEnabled(!compartilhando)} icon={compartilhando ? MonitorOff : Monitor}
          rotulo={compartilhando ? "Parar de compartilhar" : "Compartilhar tela"} destaque={compartilhando} desabilitado={!podeFalar} />
        <Controle onClick={alternarMao} icon={Hand} rotulo={maoLevantada ? "Baixar a mão" : "Levantar a mão"} destaque={maoLevantada} desabilitado={!podeFalar} />

        <div className="mx-1 h-8 w-px" style={{ background: "var(--via-border)" }} />

        <Controle onClick={aoAlternarParticipantes} icon={Users} rotulo={mostrarParticipantes ? "Ocultar participantes" : "Mostrar participantes"} destaque={mostrarParticipantes} testId="controle-participantes" />
        <Controle onClick={aoAlternarPainelDeTranscricao} icon={mostrarTranscricao ? Captions : CaptionsOff} rotulo={mostrarTranscricao ? "Ocultar transcrição" : "Mostrar transcrição"} destaque={mostrarTranscricao} testId="controle-painel-transcricao" />
        {ehAnfitriao && registro?.aoAlternarTranscricao && (
          <Controle onClick={registro.aoAlternarTranscricao} icon={Captions} rotulo={registro.transcrevendo ? "Parar a transcrição" : "Transcrever a reunião"} destaque={registro.transcrevendo} testId="controle-transcrever" />
        )}
        {ehAnfitriao && registro?.aoAlternarCoach && (
          <Controle onClick={registro.aoAlternarCoach} icon={Compass} rotulo={registro.mostrarCoach ? "Ocultar o coach" : "Mostrar o coach"} destaque={!!registro.mostrarCoach} testId="controle-coach" />
        )}
        {ehAnfitriao && registro?.aoAlternarGravacao && (
          <Controle onClick={registro.aoAlternarGravacao} icon={Circle} rotulo={registro.gravando ? "Parar a gravação" : "Gravar a reunião (áudio)"} destrutivo={registro.gravando} desabilitado={registro.gravacaoOcupada} testId="controle-gravar" />
        )}
        {ehAnfitriao && linkDoConvidado && (
          <Controle onClick={copiarLink} icon={copiado ? Check : Link2} rotulo={copiado ? "Link copiado" : "Copiar link do convidado"} destaque={copiado} />
        )}
        <Controle onClick={alternarTelaCheia} icon={telaCheia ? Minimize : Maximize} rotulo={telaCheia ? "Sair da tela cheia" : "Tela cheia"} />

        <div className="mx-1 h-8 w-px" style={{ background: "var(--via-border)" }} />

        <Controle onClick={sair} icon={PhoneOff} rotulo="Sair da reunião" destrutivo testId="controle-sair" />
        {ehAnfitriao && aoEncerrar && (
          <Button type="button" variant="destructive" className="gap-2 rounded-full" onClick={aoEncerrar} disabled={encerrando} data-testid="controle-encerrar">
            {encerrando ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} /> : <Square className="h-4 w-4" strokeWidth={1.5} />}
            {encerrando ? "Encerrando…" : "Encerrar para todos"}
          </Button>
        )}
      </div>

      <span className="flex w-[100px] justify-end">
        {!podeFalar && <Badge variant="outline">Aguardando</Badge>}
      </span>
    </div>
  );
}
