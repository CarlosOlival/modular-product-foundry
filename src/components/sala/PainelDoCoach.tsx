import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Circle, Copy, Loader2, Play, Compass, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAnalisarComCoach, usePlaybooks } from "@/hooks/useCoach";
import {
  type Dica, ESPERA_APOS_FALHA_MS, type EstadoDoCoach, INTERVALO_DO_COACH_MS, type ItemAvaliado, ROTULO_DA_DICA, ROTULO_DO_STATUS, segundosParaProxima, type StatusDoItem,
} from "@/lib/coach";

const PADRAO = "__padrao__";
/** Respostas em que insistir não ajuda: o relógio para até a pessoa clicar. */
const ERRO_QUE_PARA = /encerrad|desligad|não encontrad|Só o anfitrião/i;

const ICONE_DO_STATUS: Record<StatusDoItem, { Icone: typeof CheckCircle2; cor: string }> = {
  sim: { Icone: CheckCircle2, cor: "var(--via-success)" },
  nao: { Icone: XCircle, cor: "var(--via-danger)" },
  parcial: { Icone: AlertCircle, cor: "var(--via-warning)" },
  pendente: { Icone: Circle, cor: "var(--via-text-muted)" },
};

function Checklist({ itens }: { itens: ItemAvaliado[] }) {
  if (!itens.length) return <p className="py-2 text-sm" style={{ color: "var(--via-text-muted)" }}>O checklist aparece depois da primeira análise.</p>;
  return (
    <ul className="space-y-1">
      {itens.map((i) => {
        const { Icone, cor } = ICONE_DO_STATUS[i.status] ?? ICONE_DO_STATUS.pendente;
        return (
          <li key={i.id}>
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="flex items-center gap-2 rounded-md px-2 py-1.5" data-testid={`coach-item-${i.id}`}>
                  <Icone className="h-4 w-4 shrink-0" strokeWidth={1.5} style={{ color: cor }} aria-label={ROTULO_DO_STATUS[i.status]} />
                  <span className="truncate text-sm" style={{ color: "var(--via-text-primary)" }}>{i.label}</span>
                </div>
              </TooltipTrigger>
              {i.comentario && <TooltipContent side="left" className="max-w-xs"><p className="text-xs">{i.comentario}</p></TooltipContent>}
            </Tooltip>
          </li>
        );
      })}
    </ul>
  );
}

function CartaoDeDica({ dica }: { dica: Dica }) {
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(dica.texto);
      toast.success("Copiado.");
    } catch {
      toast.error("Não deu para copiar.");
    }
  };
  const cor = dica.tipo === "alerta" ? { background: "var(--via-warning-bg)", color: "var(--via-warning-text)" }
    : dica.tipo === "ponto_positivo" ? { background: "var(--via-success-bg)", color: "var(--via-success-text)" }
    : { background: "var(--via-blue-soft)", color: "var(--via-navy)" };
  return (
    <div className="rounded-lg border p-3" style={{ borderColor: "var(--via-border)", opacity: dica.resolvida ? 0.5 : 1 }} data-testid="coach-dica">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full px-2 py-0.5 text-[11px] font-medium" style={cor}>{ROTULO_DA_DICA[dica.tipo] ?? "Dica"}</span>
          {dica.prioridade === "alta" && !dica.resolvida && <Badge variant="destructive" className="px-1.5 py-0 text-[10px]">agora</Badge>}
        </div>
        {dica.tipo === "sugestao_fala" && (
          <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={copiar} aria-label="Copiar a frase">
            <Copy className="h-3 w-3" strokeWidth={1.5} />
          </Button>
        )}
      </div>
      <p className="mt-1.5 text-sm leading-relaxed" style={{ color: "var(--via-text-body)" }}>{dica.texto}</p>
    </div>
  );
}

/**
 * Painel lateral do coach (portado do CoachingSidebar do LiveCoach): só o
 * anfitrião vê. Escolhe o playbook, acompanha o checklist e as dicas, e a
 * análise roda sozinha a cada minuto enquanto a transcrição estiver ligada.
 */
export function PainelDoCoach({ roomId, estado, transcrevendo }: { roomId: string; estado: EstadoDoCoach | null; transcrevendo: boolean }) {
  const { data: playbooks } = usePlaybooks();
  const analisar = useAnalisarComCoach(roomId);
  const [playbookId, setPlaybookId] = useState<string>(estado?.playbook_id ?? PADRAO);
  const [segundos, setSegundos] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  // Última tentativa deste navegador (com sucesso ou não) e quanto esperar depois dela.
  const ultimaTentativaRef = useRef<number | null>(estado ? new Date(estado.analisado_em).getTime() : null);
  const esperaRef = useRef(INTERVALO_DO_COACH_MS);
  const paradoRef = useRef(false);
  const rodandoRef = useRef(false);

  // Playbook apagado pelo admin: volta para o embutido em vez de insistir num id morto.
  useEffect(() => {
    if (playbooks && playbookId !== PADRAO && !playbooks.some((p) => p.id === playbookId)) setPlaybookId(PADRAO);
  }, [playbooks, playbookId]);

  const rodar = async (forcar: boolean) => {
    if (rodandoRef.current) return;
    rodandoRef.current = true;
    ultimaTentativaRef.current = Date.now();
    if (forcar) paradoRef.current = false;
    setErro(null);
    setAviso(null);
    try {
      const r = await analisar.mutateAsync({ playbookId: playbookId === PADRAO ? null : playbookId, embutido: playbookId === PADRAO, forcar });
      esperaRef.current = r.pulado ? ESPERA_APOS_FALHA_MS : INTERVALO_DO_COACH_MS;
      if (r.pulado === "cedo") setErro("Aguarde alguns segundos entre análises.");
      else if (r.pulado === "sem_novidade") setErro("Nada novo na transcrição desde a última análise.");
      else if (r.pulado === "em_andamento") setErro("Outra análise está em andamento (outra aba?).");
      if (r.aviso) setAviso(r.aviso);
      else if (r.conhecimento_indisponivel) setAviso("A base de conhecimento não respondeu; a análise saiu sem ela.");
    } catch (e) {
      const original = e instanceof Error ? e.message : "";
      setErro(mensagemDeErro(e, "obter a análise do coach"));
      esperaRef.current = ESPERA_APOS_FALHA_MS;
      if (ERRO_QUE_PARA.test(original)) paradoRef.current = true;
    } finally {
      rodandoRef.current = false;
    }
  };

  // Relógio: roda sozinho com a transcrição ligada, respeitando a espera depois de erro ou de "nada novo".
  useEffect(() => {
    const id = setInterval(() => {
      const restante = segundosParaProxima(ultimaTentativaRef.current, esperaRef.current);
      setSegundos(restante);
      if (restante === 0 && transcrevendo && !paradoRef.current && !rodandoRef.current) void rodar(false);
    }, 1000);
    return () => clearInterval(id);
    // rodar lê playbookId do render atual; os refs guardam o resto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transcrevendo, playbookId]);

  const ativas = (estado?.dicas ?? []).filter((d) => !d.resolvida);
  const resolvidas = (estado?.dicas ?? []).filter((d) => d.resolvida);

  return (
    <aside className="flex h-full w-[320px] flex-col border-l" style={{ borderColor: "var(--via-border)", background: "var(--via-surface)" }} data-testid="sala-coach">
      <div className="space-y-3 border-b p-3" style={{ borderColor: "var(--via-border)" }}>
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4" strokeWidth={1.5} aria-hidden />
          <span className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>Coach</span>
        </div>
        <Select value={playbookId} onValueChange={setPlaybookId}>
          <SelectTrigger aria-label="Playbook" data-testid="coach-playbook"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={PADRAO}>Reunião de vendas (padrão)</SelectItem>
            {(playbooks ?? []).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}{p.is_default ? " · padrão da empresa" : ""}</SelectItem>)}
          </SelectContent>
        </Select>
        <div>
          <div className="mb-1 flex items-center justify-between text-xs" style={{ color: "var(--via-text-muted)" }}>
            <span>Progresso do checklist</span>
            <span style={{ color: "var(--via-text-primary)" }}>{estado?.progresso ?? 0}%</span>
          </div>
          <Progress value={estado?.progresso ?? 0} aria-label="Progresso do checklist" />
        </div>
      </div>

      <ScrollArea className="flex-1 p-3">
        <div className="space-y-4">
          <div>
            <h3 className="mb-1 text-xs font-medium uppercase" style={{ color: "var(--via-text-muted)", letterSpacing: "var(--via-ls-label)" }}>Checklist</h3>
            <Checklist itens={estado?.checklist ?? []} />
          </div>
          <div>
            <h3 className="mb-1 text-xs font-medium uppercase" style={{ color: "var(--via-text-muted)", letterSpacing: "var(--via-ls-label)" }}>Dicas ({ativas.length})</h3>
            <div className="space-y-2">
              {ativas.length === 0 && <p className="text-sm" style={{ color: "var(--via-text-muted)" }}>{transcrevendo ? "A primeira análise sai em até um minuto de conversa." : "Ligue a transcrição para o coach acompanhar."}</p>}
              {ativas.map((d) => <CartaoDeDica key={d.id} dica={d} />)}
            </div>
          </div>
          {resolvidas.length > 0 && (
            <div>
              <h3 className="mb-1 text-xs font-medium uppercase" style={{ color: "var(--via-text-muted)", letterSpacing: "var(--via-ls-label)" }}>Já atendidas ({resolvidas.length})</h3>
              <div className="space-y-2">{resolvidas.map((d) => <CartaoDeDica key={d.id} dica={d} />)}</div>
            </div>
          )}
        </div>
      </ScrollArea>

      <div className="space-y-2 border-t p-3" style={{ borderColor: "var(--via-border)" }}>
        {erro && <p className="text-xs" style={{ color: "var(--via-danger-text)" }} role="alert">{erro}</p>}
        {aviso && <p className="text-xs" style={{ color: "var(--via-warning-text)" }} role="status">{aviso}</p>}
        <div className="flex items-center justify-between text-xs" style={{ color: "var(--via-text-muted)" }}>
          <span>{transcrevendo ? (paradoRef.current ? "Automático pausado" : segundos > 0 ? `Próxima análise em ${segundos}s` : "Analisando quando houver fala nova") : "Transcrição desligada"}</span>
          <span>{estado?.trechos_lidos ?? 0} trechos</span>
        </div>
        <p className="text-[11px]" style={{ color: "var(--via-text-muted)" }}>Sugestões de fala são para conferir antes de dizer; a IA pode errar.</p>
        <Button size="sm" className="w-full gap-1.5" onClick={() => rodar(true)} disabled={analisar.isPending} data-testid="coach-analisar">
          {analisar.isPending ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} /> : <Play className="h-4 w-4" strokeWidth={1.5} />}
          {analisar.isPending ? "Analisando…" : "Analisar agora"}
        </Button>
      </div>
    </aside>
  );
}
