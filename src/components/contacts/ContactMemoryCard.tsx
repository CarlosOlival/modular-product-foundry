import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useState } from "react";
import { toast } from "sonner";
import { Check, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDateTime } from "@/lib/format";
import { CAMPOS_LEAD, ROTULO_CAMPO, STATUS_LABEL, temAlgo, type ChaveCampo } from "@/lib/clientMemory";
import { useClientMemory, useConfirmMemoryField } from "@/hooks/useClientMemory";

/**
 * Ficha do contato > "O que a IA sabe": campos extraídos das conversas com a
 * origem (inferido ou confirmado). Editar um campo confirma o valor e a IA
 * deixa de sobrescrevê-lo.
 *
 * DS SUBIDO (auditoria 29/10, M5): só aparece o que a IA já sabe. Os campos
 * vazios não ocupam a ficha com "não sabemos"; quem sabe algo adiciona pelo
 * "Adicionar o que você já sabe".
 */
export function ContactMemoryCard({ contactId }: { contactId: string }) {
  const { data: memoria, isLoading } = useClientMemory(contactId);
  const confirmar = useConfirmMemoryField(contactId);
  const [editando, setEditando] = useState<{ chave: ChaveCampo; valor: string } | null>(null);
  const [adicionando, setAdicionando] = useState(false);

  const salvar = async () => {
    if (!editando || !memoria) return;
    try {
      await confirmar.mutateAsync({ memoria, chave: editando.chave, valor: editando.valor });
      setEditando(null);
      setAdicionando(false);
      toast.success("Informação confirmada.");
    } catch (e) {
      toast.error(mensagemDeErro(e, "confirmar a informação"));
    }
  };

  if (isLoading || !memoria) return <Skeleton className="h-24 w-full" />;
  const si = memoria.sales_intelligence;
  const conhecidos = CAMPOS_LEAD.filter((k) => !!memoria.lead_state[k]?.value);
  const vazios = CAMPOS_LEAD.filter((k) => !memoria.lead_state[k]?.value);
  // O campo vazio em edição entra na lista enquanto a pessoa digita.
  const visiveis = editando && !conhecidos.includes(editando.chave) ? [...conhecidos, editando.chave] : conhecidos;

  return (
    <div className="via-card space-y-3 p-5" data-testid="contact-memory">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-medium" style={{ color: "var(--via-text-primary)" }}>
          O que a IA sabe
        </h2>
        <div className="flex items-center gap-2 text-xs" style={{ color: "var(--via-text-muted)" }}>
          {si.score !== null && <Badge variant={si.score >= 70 ? "default" : "secondary"} data-testid="memory-score">Score {si.score}</Badge>}
          {memoria.interaction_summary.last_analyzed_at ? `analisado ${formatDateTime(memoria.interaction_summary.last_analyzed_at)}` : "ainda sem análise"}
        </div>
      </div>
      {visiveis.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {visiveis.map((k) => {
            const c = memoria.lead_state[k];
            const emEdicao = editando?.chave === k;
            return (
              <li key={k} className="rounded-md border p-2" style={{ borderColor: "var(--via-border)" }} data-testid={`memory-${k}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs" style={{ color: "var(--via-text-muted)" }}>{ROTULO_CAMPO[k]}</span>
                  {!emEdicao && (
                    <Button size="sm" variant="ghost" className="h-6 px-1" onClick={() => setEditando({ chave: k, valor: c?.value ?? "" })} aria-label={`Editar ${ROTULO_CAMPO[k]}`}>
                      <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </Button>
                  )}
                </div>
                {emEdicao ? (
                  <div className="mt-1 flex items-center gap-1">
                    <Input value={editando.valor} onChange={(e) => setEditando({ chave: k, valor: e.target.value })} className="h-8" data-testid={`memory-input-${k}`} onKeyDown={(e) => { if (e.key === "Enter") void salvar(); }} />
                    <Button size="sm" className="h-8" onClick={salvar} disabled={confirmar.isPending} aria-label="Confirmar" data-testid={`memory-save-${k}`}><Check className="h-4 w-4" strokeWidth={1.5} /></Button>
                  </div>
                ) : (
                  <p className="text-sm" style={{ color: c?.value ? "var(--via-text-primary)" : "var(--via-text-muted)" }}>
                    {c?.value}
                    {c?.value && <span className="ml-1 text-xs" style={{ color: c.status === "confirmed" ? "var(--via-text-primary)" : "var(--via-text-muted)" }}>· {STATUS_LABEL[c.status]}</span>}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-sm" style={{ color: "var(--via-text-muted)" }}>
        {temAlgo(memoria) ? "A IA preenche o resto à medida que a conversa acontece." : "A IA preenche à medida que a conversa acontece."}
      </p>
      {vazios.length > 0 && !editando && (
        adicionando ? (
          <Select onValueChange={(v) => setEditando({ chave: v as ChaveCampo, valor: "" })}>
            <SelectTrigger className="h-9 max-w-xs" aria-label="Campo para adicionar" data-testid="memory-adicionar-campo">
              <SelectValue placeholder="Escolha o que você sabe" />
            </SelectTrigger>
            <SelectContent>
              {vazios.map((k) => (
                <SelectItem key={k} value={k} data-testid={`memory-opcao-${k}`}>{ROTULO_CAMPO[k]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setAdicionando(true)} data-testid="memory-adicionar">
            <Plus className="h-4 w-4" strokeWidth={1.5} /> Adicionar o que você já sabe
          </Button>
        )
      )}
      {(si.interests.length > 0 || si.pains.length > 0 || si.objections.length > 0 || si.summary) && (
        <div className="space-y-1 text-sm" style={{ color: "var(--via-text-body)" }}>
          {si.interests.length > 0 && <p><span style={{ color: "var(--via-text-muted)" }}>Interesses:</span> {si.interests.join(", ")}</p>}
          {si.pains.length > 0 && <p><span style={{ color: "var(--via-text-muted)" }}>Dores:</span> {si.pains.join(", ")}</p>}
          {si.objections.length > 0 && <p><span style={{ color: "var(--via-text-muted)" }}>Objeções:</span> {si.objections.join(", ")}</p>}
          {si.summary && <p data-testid="memory-summary"><span style={{ color: "var(--via-text-muted)" }}>Resumo:</span> {si.summary}</p>}
        </div>
      )}
    </div>
  );
}
