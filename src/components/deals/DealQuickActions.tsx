import { useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, MessageCircle, MoreHorizontal, RotateCcw, Trash2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAbrirConversa } from "@/hooks/useAbrirConversa";
import { useDeleteDeal, useLossReasons, useUpdateDeal, type Deal } from "@/hooks/useDeals";
import { mensagemDeErro } from "@/lib/mensagemDeErro";

const SEM_MOTIVO = "__none__";

type Props = {
  deal: Deal;
  /** Chamado depois de excluir (o painel do negócio fecha, por exemplo). */
  onExcluido?: () => void;
};

type DialogoAberto = "perda" | "exclusao" | null;

/**
 * Ações do dia a dia de um negócio num menu só: ganho, perdido, reabrir, abrir a
 * conversa do contato e excluir. Fica no card do kanban e no resumo do negócio,
 * para ninguém precisar abrir a página completa só para fechar um negócio.
 *
 * O kanban pode ter centenas de cards: aqui fica só o botão e um estado. As
 * consultas e os diálogos montam quando o menu ou o diálogo abre.
 */
export function DealQuickActions({ deal, onExcluido }: Props) {
  const [dialogo, setDialogo] = useState<DialogoAberto>(null);

  return (
    // O menu e os diálogos são filhos (no React) do card arrastável e clicável:
    // sem parar o clique aqui, escolher um item abriria o resumo do negócio. O
    // `draggable` com o arrasto cancelado impede o card de ser arrastado pelo botão.
    <span
      onClick={(e) => e.stopPropagation()}
      draggable
      onDragStart={(e) => { e.preventDefault(); e.stopPropagation(); }}
    >
      {/* Não modal: abrir um diálogo a partir de um item de menu modal disputa o
          foco com o menu que fecha e pode deixar a página sem clique. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost" size="icon" className="h-7 w-7 shrink-0"
            aria-label={`Ações do negócio ${deal.title}`} data-testid="deal-acoes"
          >
            <MoreHorizontal className="h-4 w-4" strokeWidth={1.5} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <ItensDoMenu deal={deal} onAbrirDialogo={setDialogo} />
        </DropdownMenuContent>
      </DropdownMenu>

      {dialogo === "perda" && <DialogoDePerda deal={deal} onFechar={() => setDialogo(null)} />}
      {dialogo === "exclusao" && (
        <DialogoDeExclusao deal={deal} onFechar={() => setDialogo(null)} onExcluido={onExcluido} />
      )}
    </span>
  );
}

/** Conteúdo do menu: só existe com o menu aberto, então os hooks não pesam no kanban. */
function ItensDoMenu({ deal, onAbrirDialogo }: { deal: Deal; onAbrirDialogo: (d: DialogoAberto) => void }) {
  const atualizar = useUpdateDeal();
  const { abrirConversa, buscando } = useAbrirConversa();
  const contatoId = deal.contact?.id ?? null;

  const mudar = async (patch: Parameters<typeof atualizar.mutateAsync>[0], sucesso: string, acao: string) => {
    try {
      await atualizar.mutateAsync(patch);
      toast.success(sucesso);
    } catch (e) {
      toast.error(mensagemDeErro(e, acao));
    }
  };

  return (
    <>
      {deal.status === "open" ? (
        <>
          <DropdownMenuItem
            disabled={atualizar.isPending}
            onSelect={() => mudar({ id: deal.id, status: "won", probability: 100 }, "Negócio marcado como ganho.", "atualizar o negócio")}
          >
            <CheckCircle2 className="mr-2 h-4 w-4" strokeWidth={1.5} /> Marcar como ganho
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onAbrirDialogo("perda")}>
            <XCircle className="mr-2 h-4 w-4" strokeWidth={1.5} /> Marcar como perdido
          </DropdownMenuItem>
        </>
      ) : (
        <DropdownMenuItem
          disabled={atualizar.isPending}
          onSelect={() => mudar({ id: deal.id, status: "open", loss_reason_id: null }, "Negócio reaberto.", "reabrir o negócio")}
        >
          <RotateCcw className="mr-2 h-4 w-4" strokeWidth={1.5} /> Reabrir
        </DropdownMenuItem>
      )}
      {contatoId && (
        <DropdownMenuItem onSelect={() => abrirConversa(contatoId)} disabled={buscando}>
          <MessageCircle className="mr-2 h-4 w-4" strokeWidth={1.5} /> Abrir conversa
        </DropdownMenuItem>
      )}
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={() => onAbrirDialogo("exclusao")}>
        <Trash2 className="mr-2 h-4 w-4" strokeWidth={1.5} /> Excluir
      </DropdownMenuItem>
    </>
  );
}

function DialogoDePerda({ deal, onFechar }: { deal: Deal; onFechar: () => void }) {
  const atualizar = useUpdateDeal();
  const { data: motivos } = useLossReasons();
  const [motivo, setMotivo] = useState(SEM_MOTIVO);

  const confirmar = async () => {
    try {
      await atualizar.mutateAsync({
        id: deal.id, status: "lost", probability: 0, loss_reason_id: motivo === SEM_MOTIVO ? null : motivo,
      });
      toast.success("Negócio marcado como perdido.");
      onFechar();
    } catch (e) {
      toast.error(mensagemDeErro(e, "atualizar o negócio"));
    }
  };

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Marcar como perdido</DialogTitle>
          <DialogDescription>
            Escolha o motivo da perda. Ele alimenta os relatórios de motivos de perda.
          </DialogDescription>
        </DialogHeader>
        <div className="py-2">
          <Select value={motivo} onValueChange={setMotivo}>
            <SelectTrigger aria-label="Motivo da perda" data-testid="deal-loss-reason">
              <SelectValue placeholder="Motivo da perda" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={SEM_MOTIVO}>Sem motivo específico</SelectItem>
              {(motivos ?? []).map((m) => (
                <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>Cancelar</Button>
          <Button onClick={confirmar} disabled={atualizar.isPending} data-testid="deal-confirm-lost">
            Confirmar perda
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DialogoDeExclusao({ deal, onFechar, onExcluido }: { deal: Deal; onFechar: () => void; onExcluido?: () => void }) {
  const excluir = useDeleteDeal();

  const confirmar = async () => {
    try {
      await excluir.mutateAsync(deal.id);
      toast.success("Negócio excluído.");
      onExcluido?.();
    } catch (e) {
      toast.error(mensagemDeErro(e, "excluir o negócio"));
    }
  };

  return (
    <AlertDialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Excluir este negócio?</AlertDialogTitle>
          <AlertDialogDescription>
            O negócio sai da lista permanentemente, junto com seus produtos vinculados. As atividades
            e emails ligados a ele deixam de apontar para o negócio, mas não são apagados.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={confirmar} data-testid="deal-confirm-delete">Excluir</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
