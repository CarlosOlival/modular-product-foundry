import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ClipboardList, Link2, Loader2, Square } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageTitle } from "@/components/layout/PageTitle";
import { ErrorState } from "@/components/ErrorState";
import { PageSkeleton } from "@/components/PageSkeleton";
import { PreviaDaCamera, type EscolhaDeMidia } from "@/components/sala/PreviaDaCamera";
import { SalaAoVivo } from "@/components/sala/SalaAoVivo";
import { ConviteDaSalaDialog } from "@/components/sala/ConviteDaSalaDialog";
import { AtaDaReuniao } from "@/components/sala/AtaDaReuniao";
import { useAuth } from "@/hooks/useAuth";
import { useAcaoNaSala, useBriefing, useEntrarNaSala, useSala, useSalaPronta, type ConexaoDaSala } from "@/hooks/useSala";
import { formatarQuando, linkDoConvidado, rotuloDoStatus } from "@/lib/sala";

/**
 * /reuniao/:id, a sala vista por quem tem conta: o anfitrião inicia, a equipe
 * entra. Tela cheia, sem o menu, porque é uma videochamada. A volta é para o
 * negócio (quando há) ou para a Agenda.
 */
export default function ReuniaoPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();
  const { data: sala, isLoading, error, refetch } = useSala(id ?? null);
  const pronta = useSalaPronta();
  const entrar = useEntrarNaSala();
  const acao = useAcaoNaSala(id ?? null);
  const briefing = useBriefing(id ?? null);
  const [conexao, setConexao] = useState<ConexaoDaSala | null>(null);
  const [midia, setMidia] = useState<EscolhaDeMidia>({ camera: true, microfone: true });
  const [convite, setConvite] = useState<{ link: string; expiraEm: string | null } | null>(null);
  const [linkAtual, setLinkAtual] = useState<string | null>(null);

  const voltarPara = sala?.deal_id ? `/deals/${sala.deal_id}` : "/agenda";
  const ehAnfitriao = !!sala && sala.host_user_id === user?.id;
  const podeGerir = ehAnfitriao || isAdmin;

  const entrarNaSala = async () => {
    if (!id) return;
    try {
      setConexao(await entrar.mutateAsync(id));
    } catch (e) {
      toast.error(mensagemDeErro(e, "entrar na sala"));
    }
  };

  const novoConvite = async () => {
    try {
      const r = await acao.mutateAsync({ acao: "novo_convite" });
      if (!r.guest_token) throw new Error("O servidor não devolveu o convite.");
      const link = linkDoConvidado(window.location.origin, r.guest_token);
      setLinkAtual(link);
      setConvite({ link, expiraEm: r.guest_token_expires_at ?? null });
    } catch (e) {
      toast.error(mensagemDeErro(e, "gerar o convite"));
    }
  };

  const gerarBriefing = async () => {
    try {
      await briefing.mutateAsync();
      toast.success("Briefing pronto.");
    } catch (e) {
      toast.error(mensagemDeErro(e, "gerar o briefing"));
    }
  };

  const encerrar = async () => {
    try {
      const r = await acao.mutateAsync({ acao: "encerrar" });
      setConexao(null);
      if (r.aviso) toast.warning(r.aviso); else toast.success("Reunião encerrada. A ata é gerada em instantes, se houver transcrição.");
      await refetch();
    } catch (e) {
      toast.error(mensagemDeErro(e, "encerrar"));
    }
  };

  const admitir = (identity: string) => acao.mutateAsync({ acao: "admitir", identity }).catch((e) => toast.error(mensagemDeErro(e, "admitir a pessoa")));
  const remover = (identity: string) => acao.mutateAsync({ acao: "remover", identity }).catch((e) => toast.error(mensagemDeErro(e, "remover a pessoa")));

  if (isLoading) return <PageSkeleton />;
  if (error) return <div className="p-6"><ErrorState title="Não foi possível abrir a sala" error={error} /></div>;
  if (!sala) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 p-6 text-center" style={{ background: "var(--via-bg)" }}>
        <h1 className="font-display text-xl font-medium" style={{ color: "var(--via-text-primary)" }}>Sala não encontrada</h1>
        <p className="text-sm" style={{ color: "var(--via-text-body)" }}>Ela pode ter sido apagada ou pertence a outra conta.</p>
        <Button asChild variant="outline"><Link to="/agenda">Ir para a Agenda</Link></Button>
      </div>
    );
  }

  if (conexao) {
    return (
      <SalaAoVivo conexao={conexao} roomId={sala.id} titulo={sala.title} midia={midia} aoSair={() => { setConexao(null); refetch(); }}
        aoEncerrar={podeGerir ? encerrar : undefined} encerrando={acao.isPending && acao.variables?.acao === "encerrar"}
        aoAdmitir={ehAnfitriao ? admitir : undefined} aoRemover={ehAnfitriao ? remover : undefined} ocupado={acao.isPending} linkDoConvidado={linkAtual} />
    );
  }

  const encerrada = sala.status === "ended";
  return (
    <div className="min-h-screen" style={{ background: "var(--via-bg)" }} data-testid="reuniao-page">
      <div className="mx-auto flex max-w-5xl flex-col gap-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button asChild variant="ghost" size="sm" className="gap-1">
            <Link to={voltarPara}><ArrowLeft className="h-4 w-4" strokeWidth={1.5} /> Voltar</Link>
          </Button>
          <Badge variant={encerrada ? "secondary" : "default"} data-testid="reuniao-status">{rotuloDoStatus(sala.status)}</Badge>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <section className="via-card space-y-4 p-6">
            <PageTitle
              eyebrow="Reunião"
              title={sala.title}
              className="mb-0"
              description={
                <>
                  {ehAnfitriao ? "Você é o anfitrião desta sala." : "Você entra como membro da equipe."}
                  {sala.started_at ? ` Começou ${formatarQuando(sala.started_at)}.` : ""}
                  {sala.ended_at ? ` Encerrada ${formatarQuando(sala.ended_at)}.` : ""}
                </>
              }
            />
            {encerrada ? (
              <AtaDaReuniao sala={sala} podeGerar={podeGerir} />
            ) : (
              <>
                <PreviaDaCamera escolha={midia} onChange={setMidia} />
                {!pronta && (
                  <p className="text-sm" style={{ color: "var(--via-warning-text)" }}>
                    Falta cadastrar a URL, a API Key e o API Secret do LiveKit em <Link to="/settings/integrations?integration=sala" className="underline">Configurações &gt; Integrações &gt; Sala de reunião</Link>.
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button size="lg" onClick={entrarNaSala} disabled={entrar.isPending || !pronta} className="min-w-[200px]" data-testid="reuniao-entrar">
                    {entrar.isPending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" strokeWidth={1.5} /> Conectando…</> : ehAnfitriao ? "Iniciar reunião" : "Entrar na sala"}
                  </Button>
                  {podeGerir && (
                    <Button variant="outline" size="lg" className="gap-1.5" onClick={novoConvite} disabled={acao.isPending} data-testid="reuniao-novo-convite">
                      <Link2 className="h-4 w-4" strokeWidth={1.5} /> {sala.tem_convite === false ? "Gerar convite" : "Novo convite"}
                    </Button>
                  )}
                </div>
              </>
            )}
          </section>

          <aside className="via-card space-y-3 p-5">
            {!encerrada && (sala.contact_id || sala.deal_id) && (
              <div className="space-y-2 border-b pb-3" style={{ borderColor: "var(--via-border)" }}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>Briefing</h2>
                  <Button variant="outline" size="sm" className="gap-1.5" onClick={gerarBriefing} disabled={briefing.isPending} data-testid="reuniao-briefing">
                    {briefing.isPending ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} /> : <ClipboardList className="h-4 w-4" strokeWidth={1.5} />}
                    {briefing.isPending ? "Gerando…" : sala.briefing_md ? "Atualizar" : "Gerar briefing"}
                  </Button>
                </div>
                {sala.briefing_md
                  ? <p className="whitespace-pre-wrap text-sm" style={{ color: "var(--via-text-body)" }} data-testid="reuniao-briefing-texto">{sala.briefing_md}</p>
                  : <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>Resumo prévio com o que o CRM sabe do contato, do negócio e das conversas. Só o que está registrado; nada inventado.</p>}
              </div>
            )}
            <h2 className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>Como funciona</h2>
            <ul className="space-y-2 text-sm" style={{ color: "var(--via-text-body)" }}>
              <li>O cliente entra pelo link do convidado, sem conta, e fica na sala de espera.</li>
              <li>Quem inicia a reunião admite cada convidado no painel de participantes.</li>
              <li>O convite vence 1 hora depois do fim previsto; "Novo convite" gera outro link e cancela o anterior.</li>
              <li>Na barra da sala, o anfitrião liga a transcrição e a gravação de áudio; todos veem o aviso. Ao encerrar, a ata e as tarefas vão para o negócio.</li>
            </ul>
            {podeGerir && !encerrada && (
              <Button variant="ghost" size="sm" className="gap-1.5" onClick={encerrar} disabled={acao.isPending} style={{ color: "var(--via-danger-text)" }} data-testid="reuniao-encerrar">
                <Square className="h-4 w-4" strokeWidth={1.5} /> Encerrar e cancelar o convite
              </Button>
            )}
            {sala.deal_id && (
              <Button variant="outline" size="sm" onClick={() => navigate(`/deals/${sala.deal_id}`)}>Ver o negócio</Button>
            )}
          </aside>
        </div>
      </div>

      {convite && (
        <ConviteDaSalaDialog aberto aoFechar={() => setConvite(null)} roomId={sala.id} titulo={sala.title} linkDoConvidado={convite.link} expiraEm={convite.expiraEm} />
      )}
    </div>
  );
}
