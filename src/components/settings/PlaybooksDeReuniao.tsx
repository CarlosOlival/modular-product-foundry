import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useState } from "react";
import { BookOpen, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LinkGuia } from "@/components/ajuda/LinkGuia";
import { useApagarPlaybook, usePlaybooks, useSalvarPlaybook } from "@/hooks/useCoach";
import { checklistDoTexto, type Playbook, textoDoChecklist } from "@/lib/coach";

const CHECKLIST_EXEMPLO = "Objetivo e tempo combinados: o vendedor alinhou o que a reunião resolve\nDor principal e impacto: ficou claro o problema e o que ele custa\nQuem decide: quem aprova foi confirmado\nPróximo passo datado: combinado o que acontece depois e quando";

type Form = { id?: string; name: string; meeting_type: string; playbook_content: string; checklist: string; is_default: boolean };

const vazio = (): Form => ({ name: "", meeting_type: "Reunião de vendas", playbook_content: "", checklist: "", is_default: false });
const doPlaybook = (p: Playbook): Form => ({ id: p.id, name: p.name, meeting_type: p.meeting_type, playbook_content: p.playbook_content, checklist: textoDoChecklist(p.checklist), is_default: p.is_default });

/**
 * Configurações > Agenda > Playbooks de reunião (recurso 6): o roteiro e o
 * checklist que o coach usa na sala, por tipo de reunião. Só admin edita; sem
 * nenhum cadastrado, o coach usa o playbook padrão de reunião de vendas.
 */
export function PlaybooksDeReuniao() {
  const { data: playbooks, isLoading } = usePlaybooks();
  const salvar = useSalvarPlaybook();
  const apagar = useApagarPlaybook();
  const [form, setForm] = useState<Form | null>(null);

  const gravar = async () => {
    if (!form) return;
    const checklist = checklistDoTexto(form.checklist);
    if (!form.name.trim()) { toast.error("Dê um nome ao playbook."); return; }
    try {
      await salvar.mutateAsync({ id: form.id, name: form.name, meeting_type: form.meeting_type, playbook_content: form.playbook_content.slice(0, 8000), checklist, is_default: form.is_default });
      toast.success(form.id ? "Playbook atualizado." : "Playbook criado.");
      setForm(null);
    } catch (e) {
      toast.error(mensagemDeErro(e, "salvar o playbook"));
    }
  };

  const remover = async (p: Playbook) => {
    try {
      await apagar.mutateAsync(p.id);
      toast.success("Playbook apagado.");
    } catch (e) {
      toast.error(mensagemDeErro(e, "apagar o playbook"));
    }
  };

  return (
    <section className="via-card space-y-4 p-5" data-testid="playbooks-reuniao">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BookOpen className="h-5 w-5" strokeWidth={1.5} style={{ color: "var(--via-text-muted)" }} aria-hidden />
          <div>
            <h2 className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>Playbooks de reunião</h2>
            <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>O roteiro e o checklist que o coach acompanha na sala de reunião. Sem cadastro, vale o padrão de reunião de vendas.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <LinkGuia guia="coach-reuniao" />
          <Button size="sm" className="gap-1.5" onClick={() => setForm(vazio())} data-testid="playbook-novo">
            <Plus className="h-4 w-4" strokeWidth={1.5} /> Novo playbook
          </Button>
        </div>
      </div>

      {isLoading ? null : (playbooks ?? []).length === 0 ? (
        <p className="text-sm" style={{ color: "var(--via-text-body)" }}>Nenhum playbook próprio ainda. O coach usa o padrão: objetivo, situação, dor, decisor, orçamento, prazo, objeções e próximo passo.</p>
      ) : (
        <ul className="divide-y" style={{ borderColor: "var(--via-border)" }}>
          {(playbooks ?? []).map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3" data-testid={`playbook-${p.id}`}>
              <div className="min-w-0">
                <p className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>{p.name} {p.is_default && <Badge variant="secondary" className="ml-1">padrão</Badge>}</p>
                <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>{p.meeting_type} · {p.checklist.length} itens no checklist</p>
              </div>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" className="gap-1" onClick={() => setForm(doPlaybook(p))}><Pencil className="h-4 w-4" strokeWidth={1.5} /> Editar</Button>
                <Button size="icon" variant="ghost" onClick={() => remover(p)} aria-label={`Apagar ${p.name}`} disabled={apagar.isPending}><Trash2 className="h-4 w-4" strokeWidth={1.5} /></Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={!!form} onOpenChange={(v) => { if (!v) setForm(null); }}>
        <DialogContent className="max-w-2xl" data-testid="playbook-dialog">
          <DialogHeader>
            <DialogTitle>{form?.id ? "Editar playbook" : "Novo playbook"}</DialogTitle>
            <DialogDescription>Escreva o roteiro como falaria para um vendedor novo. O checklist é um item por linha, no formato "Rótulo: o que precisa ter acontecido".</DialogDescription>
          </DialogHeader>
          {form && (
            <div className="grid gap-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="pb-nome">Nome</Label>
                  <Input id="pb-nome" value={form.name} maxLength={120} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="playbook-nome" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pb-tipo">Tipo de reunião</Label>
                  <Input id="pb-tipo" value={form.meeting_type} maxLength={80} onChange={(e) => setForm({ ...form, meeting_type: e.target.value })} placeholder="Reunião de vendas, demonstração, follow-up…" />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="pb-roteiro">Roteiro (playbook)</Label>
                <Textarea id="pb-roteiro" rows={6} value={form.playbook_content} maxLength={8000} onChange={(e) => setForm({ ...form, playbook_content: e.target.value })} placeholder="1. Abra confirmando o objetivo e o tempo. 2. Faça o cliente falar da situação atual…" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pb-checklist">Checklist (um item por linha, até 20)</Label>
                <Textarea id="pb-checklist" rows={6} value={form.checklist} onChange={(e) => setForm({ ...form, checklist: e.target.value })} placeholder={CHECKLIST_EXEMPLO} data-testid="playbook-checklist" />
              </div>
              <label className="flex items-center gap-2 text-sm" style={{ color: "var(--via-text-body)" }}>
                <Checkbox checked={form.is_default} onCheckedChange={(v) => setForm({ ...form, is_default: v === true })} /> Usar como padrão nas reuniões
              </label>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setForm(null)}>Cancelar</Button>
            <Button onClick={gravar} disabled={salvar.isPending} data-testid="playbook-salvar">{salvar.isPending ? "Salvando…" : "Salvar"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
