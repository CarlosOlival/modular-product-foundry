import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { Link } from "react-router-dom";
import { FileText, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ataDaSala, useGerarAta, useTranscricoes, useUrlDaGravacao, type SalaDeReuniao } from "@/hooks/useSala";
import { formatarQuando } from "@/lib/sala";

function Lista({ titulo, itens }: { titulo: string; itens: string[] }) {
  if (!itens.length) return null;
  return (
    <div>
      <h3 className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>{titulo}</h3>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm" style={{ color: "var(--via-text-body)" }}>
        {itens.map((i, n) => <li key={n}>{i}</li>)}
      </ul>
    </div>
  );
}

/**
 * Depois de encerrar: a ata (gerada pela IA a partir da transcrição), as
 * tarefas criadas, a gravação por URL assinada e a transcrição completa. Quem
 * pode gerar ou refazer a ata é o anfitrião ou um admin; o resto só lê.
 */
export function AtaDaReuniao({ sala, podeGerar }: { sala: SalaDeReuniao; podeGerar: boolean }) {
  const ata = ataDaSala(sala);
  const gerar = useGerarAta(sala.id);
  const { data: trechos } = useTranscricoes(sala.id);
  const { data: urlDaGravacao } = useUrlDaGravacao(sala.recording_path);

  const gerarAta = async (refazer: boolean) => {
    try {
      const r = await gerar.mutateAsync(refazer);
      if (r.pulado === "ata em andamento") toast.info("A ata está sendo gerada. Aguarde alguns segundos e recarregue.");
      else if (r.pulado) toast.info("A ata já foi gerada.");
      else if (r.aviso) toast.warning(r.aviso);
      else toast.success(r.tarefas ? `Ata pronta: ${r.tarefas} tarefa(s) criada(s) no negócio.` : "Ata pronta e registrada no negócio.");
    } catch (e) {
      toast.error(mensagemDeErro(e, "gerar a ata"));
    }
  };

  return (
    <div className="space-y-6" data-testid="ata-da-reuniao">
      <section className="via-card space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-medium" style={{ color: "var(--via-text-primary)" }}>Ata da reunião</h2>
          {podeGerar && (
            <Button variant={ata ? "ghost" : "default"} size="sm" className="gap-1.5" onClick={() => gerarAta(!!ata)} disabled={gerar.isPending} data-testid="gerar-ata">
              {gerar.isPending ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} /> : ata ? <RefreshCw className="h-4 w-4" strokeWidth={1.5} /> : <FileText className="h-4 w-4" strokeWidth={1.5} />}
              {gerar.isPending ? "Gerando…" : ata ? "Refazer ata" : "Gerar ata"}
            </Button>
          )}
        </div>
        {ata ? (
          <div className="space-y-4">
            {ata.resumo && <p className="text-sm" style={{ color: "var(--via-text-body)" }}>{ata.resumo}</p>}
            <Lista titulo="Decisões" itens={ata.decisoes} />
            <Lista titulo="Objeções do cliente" itens={ata.objecoes} />
            <Lista titulo="Próximos passos" itens={ata.proximos_passos} />
            {ata.itens.length > 0 && (
              <div>
                <h3 className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>Tarefas criadas</h3>
                <ul className="mt-1 space-y-1 text-sm" style={{ color: "var(--via-text-body)" }}>
                  {ata.itens.map((i, n) => (
                    <li key={n}>{i.responsavel}: {i.tarefa}{i.prazo ? ` (até ${formatarQuando(`${i.prazo}T12:00:00Z`)?.slice(0, 5) ?? i.prazo})` : ""}</li>
                  ))}
                </ul>
              </div>
            )}
            <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>
              Gerada {formatarQuando(sala.wrapup_at)}. A ata está na linha do tempo do negócio{sala.deal_id ? <> (<Link to={`/deals/${sala.deal_id}`} className="underline">abrir</Link>)</> : ""}; as tarefas, em Tarefas.
            </p>
          </div>
        ) : (
          <p className="text-sm" style={{ color: "var(--via-text-body)" }}>
            {trechos?.length
              ? sala.wrapup_at
                ? "A ata está sendo gerada. Se demorar mais de cinco minutos, clique em Gerar ata para tentar de novo."
                : "A transcrição está pronta. A ata é gerada sozinha ao encerrar; se não apareceu, clique em Gerar ata."
              : "Sem transcrição não há ata: na próxima reunião, ligue a transcrição pela barra da sala."}
          </p>
        )}
      </section>

      {(sala.recording_path || sala.recording_started_at) && (
        <section className="via-card space-y-2 p-6">
          <h2 className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>Gravação (áudio)</h2>
          {urlDaGravacao
            ? <audio controls src={urlDaGravacao} className="w-full" data-testid="gravacao-audio">Seu navegador não toca este áudio.</audio>
            : sala.recording_error
              ? <p className="text-sm" style={{ color: "var(--via-danger-text)" }} data-testid="gravacao-erro">{sala.recording_error}</p>
              : <p className="text-sm" style={{ color: "var(--via-text-muted)" }}>{sala.recording_path ? "Preparando o link seguro…" : "O LiveKit ainda está entregando o arquivo; volte em instantes."}</p>}
          <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>Só membros desta organização abrem a gravação; o link vale 10 minutos.</p>
        </section>
      )}

      {trechos && trechos.length > 0 && (
        <section className="via-card space-y-3 p-6">
          <h2 className="flex items-center gap-2 text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>
            <FileText className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Transcrição completa ({trechos.length} trechos)
          </h2>
          <div className="max-h-[420px] space-y-2 overflow-y-auto pr-2">
            {trechos.map((t) => (
              <p key={t.id} className="text-sm" style={{ color: "var(--via-text-body)" }}>
                <span className="font-medium" style={{ color: "var(--via-text-primary)" }}>{t.participant_name}:</span> {t.text}
              </p>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
