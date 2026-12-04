import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useEffect, useRef, useState } from "react";
import { LiveKitRoom, RoomAudioRenderer, useLocalParticipant, useLocalParticipantPermissions, useRoomInfo } from "@livekit/components-react";
import { Circle, Hourglass } from "lucide-react";
import { toast } from "sonner";
import { GradeDeVideo } from "@/components/sala/GradeDeVideo";
import { ControlesDaSala } from "@/components/sala/ControlesDaSala";
import { ListaDeParticipantes } from "@/components/sala/ListaDeParticipantes";
import { PainelDeTranscricao } from "@/components/sala/PainelDeTranscricao";
import { PainelDoCoach } from "@/components/sala/PainelDoCoach";
import { useModulos } from "@/hooks/useModulos";
import { lerEstadoDoCoach } from "@/lib/coach";
import type { EscolhaDeMidia } from "@/components/sala/PreviaDaCamera";
import { type ConexaoDaSala, useGravacao, useSala, useTranscricoes } from "@/hooks/useSala";
import { useTranscricaoAoVivo } from "@/hooks/useTranscricaoAoVivo";
import { avisoDeRegistro, lerMetadataDaSala } from "@/lib/sala";

/** Transcrição e gravação, só no navegador do anfitrião. */
function useRegistroDoAnfitriao({ roomId, gravando }: { roomId: string; gravando: boolean }) {
  const transcricao = useTranscricaoAoVivo(roomId, true);
  const gravacao = useGravacao(roomId);
  const { ligado } = useModulos();
  const [mostrarCoach, setMostrarCoach] = useState(false);
  const comCoach = ligado("coach_reuniao");
  useEffect(() => {
    if (transcricao.erro) toast.error(transcricao.erro);
  }, [transcricao.erro]);
  const alternarGravacao = async () => {
    try {
      const r = await gravacao.mutateAsync(gravando ? "parar" : "iniciar");
      if (r.ja_gravando) toast.info("A gravação já estava ligada.");
      else toast.success(gravando ? "Gravação parada. O áudio chega à sala em instantes." : "Gravando o áudio da reunião. Todos veem o aviso.");
    } catch (e) {
      toast.error(mensagemDeErro(e, "mudar a gravação"));
    }
  };
  return {
    transcrevendo: transcricao.ligada,
    aoAlternarTranscricao: () => (transcricao.ligada ? transcricao.desligar() : void transcricao.ligar()),
    gravando,
    aoAlternarGravacao: alternarGravacao,
    gravacaoOcupada: gravacao.isPending,
    parcial: transcricao.parcial,
    mostrarCoach: comCoach && mostrarCoach,
    aoAlternarCoach: comCoach ? () => setMostrarCoach((v) => !v) : undefined,
  };
}

function ConteudoDoAnfitriao(props: Parameters<typeof Conteudo>[0]) {
  const { metadata } = useRoomInfo();
  const registro = useRegistroDoAnfitriao({ roomId: props.roomId ?? "", gravando: lerMetadataDaSala(metadata).gravando });
  return <Conteudo {...props} registro={registro} />;
}

function Conteudo({ conexao, roomId, titulo, midia, aoSair, aoEncerrar, encerrando, aoAdmitir, aoRemover, ocupado, linkDoConvidado, registro }: {
  conexao: ConexaoDaSala; roomId?: string | null; titulo: string; midia: EscolhaDeMidia; aoSair: () => void; aoEncerrar?: () => void; encerrando?: boolean;
  aoAdmitir?: (identity: string) => void; aoRemover?: (identity: string) => void; ocupado?: boolean; linkDoConvidado?: string | null;
  registro?: ReturnType<typeof useRegistroDoAnfitriao>;
}) {
  const [mostrarParticipantes, setMostrarParticipantes] = useState(conexao.is_host);
  const [mostrarTranscricao, setMostrarTranscricao] = useState(false);
  const { metadata } = useRoomInfo();
  const aviso = avisoDeRegistro(lerMetadataDaSala(metadata));
  // Convidado não lê a tabela (sem conta): o painel dele mostra só o que chegar ao vivo deste navegador; membro vê tudo.
  const roomIdParaLer = conexao.identity.startsWith("guest-") ? null : roomId ?? null;
  const { data: trechos } = useTranscricoes(roomIdParaLer);
  // O estado do coach vive na sala (gravado pelo servidor); o painel lê daqui.
  const { data: salaAtual } = useSala(registro?.aoAlternarCoach ? roomIdParaLer : null);
  // Convidado entra sem publicar nem assistir; quando o anfitrião admite, o
  // LiveKit troca as permissões ao vivo e a sala abre sem recarregar.
  const permissoes = useLocalParticipantPermissions();
  const { localParticipant } = useLocalParticipant();
  const podeFalar = permissoes?.canPublish !== false;
  const aguardando = !conexao.is_host && permissoes?.canSubscribe === false;

  // Admitido: liga câmera e microfone com a escolha feita na prévia, uma vez só.
  const ligouMidia = useRef(false);
  useEffect(() => {
    if (conexao.is_host || aguardando || !podeFalar || ligouMidia.current) return;
    ligouMidia.current = true;
    const avisar = (o: string) => (e: unknown) => {
      console.error(`[sala] ligar ${o}`, e);
      toast.error(`Não deu para ligar ${o}. Confira se o navegador tem permissão e tente de novo.`);
    };
    if (midia.microfone) localParticipant.setMicrophoneEnabled(true).catch(avisar("o microfone"));
    if (midia.camera) localParticipant.setCameraEnabled(true).catch(avisar("a câmera"));
  }, [conexao.is_host, aguardando, podeFalar, midia, localParticipant]);

  return (
    <>
      <RoomAudioRenderer />
      <header className="flex items-center justify-between border-b px-4 py-2" style={{ borderColor: "var(--via-border)", background: "var(--via-surface)" }}>
        <p className="truncate text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>{titulo}</p>
        <div className="flex items-center gap-3">
          {aviso && (
            <span className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs" style={{ background: "var(--via-danger-bg)", color: "var(--via-danger-text)" }} role="status" data-testid="aviso-registro">
              <Circle className="h-2.5 w-2.5 fill-current" strokeWidth={1.5} aria-hidden /> {aviso}
            </span>
          )}
          <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>{conexao.is_host ? "Você é o anfitrião" : conexao.participant_name}</p>
        </div>
      </header>
      <div className="flex flex-1 overflow-hidden">
        {aguardando ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center" data-testid="sala-de-espera">
            <Hourglass className="h-8 w-8" strokeWidth={1.5} style={{ color: "var(--via-text-muted)" }} aria-hidden />
            <h2 className="font-display text-xl font-medium" style={{ color: "var(--via-text-primary)" }}>Você está na sala de espera</h2>
            <p className="max-w-sm text-sm" style={{ color: "var(--via-text-body)" }}>
              O anfitrião já sabe que você chegou. Assim que ele admitir, o vídeo e o áudio abrem aqui mesmo.
            </p>
          </div>
        ) : <GradeDeVideo />}
        {mostrarParticipantes && <ListaDeParticipantes ehAnfitriao={conexao.is_host} aoAdmitir={aoAdmitir} aoRemover={aoRemover} ocupado={ocupado} />}
        {registro?.mostrarCoach && roomIdParaLer && (
          <PainelDoCoach roomId={roomIdParaLer} estado={lerEstadoDoCoach(salaAtual?.coach)} transcrevendo={registro.transcrevendo} />
        )}
        {mostrarTranscricao && !aguardando && (
          <PainelDeTranscricao trechos={trechos ?? []} parcial={registro?.parcial}
            vazio={roomIdParaLer ? undefined : "A transcrição completa fica com a equipe; aqui aparece só o aviso de que está ligada."} />
        )}
      </div>
      <ControlesDaSala ehAnfitriao={conexao.is_host} aoSair={aoSair} aoEncerrar={aoEncerrar} encerrando={encerrando}
        mostrarParticipantes={mostrarParticipantes} aoAlternarParticipantes={() => setMostrarParticipantes((v) => !v)}
        mostrarTranscricao={mostrarTranscricao} aoAlternarPainelDeTranscricao={() => setMostrarTranscricao((v) => !v)}
        registro={registro} linkDoConvidado={linkDoConvidado} podeFalar={podeFalar && !aguardando} />
    </>
  );
}

/**
 * A sala conectada ao LiveKit: grade, participantes e controles. Serve ao
 * anfitrião, à equipe e ao convidado; o que muda é o token que cada um trouxe.
 */
export function SalaAoVivo({ conexao, titulo, midia, aoSair, ...resto }: {
  conexao: ConexaoDaSala; roomId?: string | null; titulo: string; midia: EscolhaDeMidia; aoSair: () => void; aoEncerrar?: () => void; encerrando?: boolean;
  aoAdmitir?: (identity: string) => void; aoRemover?: (identity: string) => void; ocupado?: boolean; linkDoConvidado?: string | null;
}) {
  // Só quem já pode publicar liga a mídia ao conectar; o convidado espera a admissão.
  const publicaAoEntrar = conexao.is_host || !conexao.identity.startsWith("guest-");
  return (
    <LiveKitRoom
      token={conexao.token}
      serverUrl={conexao.livekit_url}
      connect
      audio={publicaAoEntrar && midia.microfone}
      video={publicaAoEntrar && midia.camera}
      onDisconnected={aoSair}
      onError={(e) => toast.error(mensagemDeErro(e, "conectar à sala"))}
      className="flex h-screen flex-col"
      style={{ background: "var(--via-bg)" }}
      data-testid="sala-ao-vivo"
    >
      {conexao.is_host
        ? <ConteudoDoAnfitriao conexao={conexao} titulo={titulo} midia={midia} aoSair={aoSair} {...resto} />
        : <Conteudo conexao={conexao} titulo={titulo} midia={midia} aoSair={aoSair} {...resto} />}
    </LiveKitRoom>
  );
}
