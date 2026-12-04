import { useState } from "react";
import { toast } from "sonner";
import { Tag, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useBulkDeleteContacts, useBulkTagContacts } from "@/hooks/useContacts";
import { useTags } from "@/hooks/useTags";
import { mensagemDeErro } from "@/lib/mensagemDeErro";

type Props = {
  /** Ids selecionados que estão na lista visível. */
  ids: string[];
  onLimpar: () => void;
};

const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios);

/** Barra que aparece com contatos selecionados: aplicar tag e excluir em lote. */
export function ContactsBulkBar({ ids, onLimpar }: Props) {
  const { data: tags } = useTags();
  const aplicarTag = useBulkTagContacts();
  const excluir = useBulkDeleteContacts();
  const [tagsAbertas, setTagsAbertas] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const total = ids.length;

  if (total === 0) return null;

  const marcarComTag = async (tagId: string, nome: string) => {
    try {
      await aplicarTag.mutateAsync({ contactIds: ids, tagId });
      toast.success(`Tag "${nome}" aplicada a ${total} ${plural(total, "contato", "contatos")}.`);
      setTagsAbertas(false);
    } catch (e) {
      toast.error(mensagemDeErro(e, "aplicar a tag"));
    }
  };

  const confirmarExclusao = async () => {
    try {
      const { excluidos, naoExcluidos } = await excluir.mutateAsync(ids);
      const saiu = excluidos.length;
      if (naoExcluidos === 0) {
        toast.success(`${saiu} ${plural(saiu, "contato excluído", "contatos excluídos")}.`);
        onLimpar();
      } else {
        // O que ficou continua selecionado, para a pessoa ver quais são.
        toast.warning(
          `${saiu} de ${total} ${plural(saiu, "excluído", "excluídos")}. ${naoExcluidos} `
          + `${plural(naoExcluidos, "não pôde ser excluído", "não puderam ser excluídos")}: sem permissão ou já ${plural(naoExcluidos, "removido", "removidos")}.`,
        );
      }
    } catch (e) {
      toast.error(mensagemDeErro(e, "excluir os contatos"));
    } finally {
      setConfirmando(false);
    }
  };

  return (
    <div
      className="via-card flex flex-wrap items-center justify-between gap-3 px-4 py-2"
      role="region" aria-label="Ações para os contatos selecionados" data-testid="contatos-barra-em-massa"
    >
      <p className="text-sm font-medium" role="status" style={{ color: "var(--via-text-primary)" }}>
        {total} {plural(total, "selecionado", "selecionados")}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Popover open={tagsAbertas} onOpenChange={setTagsAbertas}>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="gap-1.5" data-testid="contatos-tag-em-massa">
              <Tag className="h-3.5 w-3.5" strokeWidth={1.5} />
              Aplicar tag
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-56 p-2" align="end">
            {(tags ?? []).length === 0 ? (
              <p className="p-2 text-sm" style={{ color: "var(--via-text-muted)" }}>
                Nenhuma tag criada ainda. Crie tags na aba Tags.
              </p>
            ) : (
              <div className="max-h-56 space-y-1 overflow-y-auto">
                {(tags ?? []).map((tag) => (
                  <button
                    key={tag.id} type="button" disabled={aplicarTag.isPending}
                    onClick={() => marcarComTag(tag.id, tag.name)}
                    className="flex w-full items-center gap-2 rounded-md p-1.5 text-left hover:bg-[var(--via-navy-06)] disabled:opacity-50"
                  >
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: tag.color }} />
                    <span className="truncate text-sm">{tag.name}</span>
                  </button>
                ))}
              </div>
            )}
          </PopoverContent>
        </Popover>
        <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setConfirmando(true)} data-testid="contatos-excluir-em-massa">
          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
          Excluir
        </Button>
        <Button variant="ghost" size="sm" className="gap-1.5" onClick={onLimpar}>
          <X className="h-3.5 w-3.5" strokeWidth={1.5} />
          Limpar seleção
        </Button>
      </div>

      <AlertDialog open={confirmando} onOpenChange={setConfirmando}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {total} {plural(total, "contato", "contatos")}?</AlertDialogTitle>
            <AlertDialogDescription>
              {plural(total, "O contato sai", "Os contatos saem")} da lista permanentemente. Negócios, atividades e
              conversas ligados a {plural(total, "ele", "eles")} deixam de apontar para o contato, mas não são
              apagados. A ação fica registrada na auditoria.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction data-testid="confirm-delete-em-massa" onClick={confirmarExclusao}>
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
