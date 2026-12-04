import { useState } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, ListPlus, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { CustomFieldDialog } from "@/components/settings/CustomFieldDialog";
import { useCustomFields, useDeleteCustomField, useReorderCustomFields } from "@/hooks/useCustomFields";
import {
  ENTIDADES, TIPOS_DE_CAMPO, opcoesDoCampo, type DefinicaoDoCampo, type EntidadeDoCampo,
} from "@/lib/camposPersonalizados";
import { mensagemDeErro } from "@/lib/mensagemDeErro";

const ONDE_APARECE: Record<EntidadeDoCampo, string> = {
  contact: "no cadastro e na ficha do contato",
  company: "no cadastro e no resumo da empresa",
  deal: "no cadastro e na página do negócio",
};

const rotuloDoTipo = (tipo: string) => TIPOS_DE_CAMPO.find((t) => t.valor === tipo)?.rotulo ?? tipo;

/**
 * Configurações > Campos personalizados: os dados próprios da empresa em
 * Contatos, Empresas e Negócios (série do aluno, número de funcionários, prazo
 * do contrato). Só administrador cria e altera; todo mundo preenche.
 */
export function CustomFieldsSettings() {
  const [entidade, setEntidade] = useState<EntidadeDoCampo>("contact");

  return (
    <Tabs value={entidade} onValueChange={(v) => setEntidade(v as EntidadeDoCampo)} className="space-y-4">
      <TabsList>
        {ENTIDADES.map((e) => (
          <TabsTrigger key={e.valor} value={e.valor} data-testid={`campos-aba-${e.valor}`}>{e.rotulo}</TabsTrigger>
        ))}
      </TabsList>
      {ENTIDADES.map((e) => (
        <TabsContent key={e.valor} value={e.valor}>
          <CamposDaEntidade entidade={e.valor} />
        </TabsContent>
      ))}
    </Tabs>
  );
}

function CamposDaEntidade({ entidade }: { entidade: EntidadeDoCampo }) {
  const { data, isLoading, error } = useCustomFields(entidade);
  const remover = useDeleteCustomField(entidade);
  const reordenar = useReorderCustomFields(entidade);
  // `null` = diálogo fechado; "novo" = criar; uma definição = editar.
  const [editando, setEditando] = useState<DefinicaoDoCampo | "novo" | null>(null);
  const [removendo, setRemovendo] = useState<DefinicaoDoCampo | null>(null);

  if (error) return <ErrorState title="Não foi possível carregar os campos" error={error} />;
  if (isLoading) return <div className="space-y-2"><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /></div>;

  const campos = data ?? [];
  const proximaOrdem = campos.reduce((maior, c) => Math.max(maior, c.field_order), -1) + 1;

  const mover = async (indice: number, direcao: -1 | 1) => {
    try {
      const naOrdem = [...campos];
      [naOrdem[indice], naOrdem[indice + direcao]] = [naOrdem[indice + direcao], naOrdem[indice]];
      await reordenar.mutateAsync(naOrdem);
    } catch (e) {
      toast.error(mensagemDeErro(e, "mudar a ordem dos campos"));
    }
  };

  const confirmarRemocao = async () => {
    if (!removendo) return;
    try {
      await remover.mutateAsync(removendo.id);
      toast.success(`Campo "${removendo.field_label}" removido.`);
    } catch (e) {
      toast.error(mensagemDeErro(e, "remover o campo"));
    } finally {
      setRemovendo(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm" style={{ color: "var(--via-text-muted)" }}>
          Os campos aparecem {ONDE_APARECE[entidade]}, na ordem desta lista.
        </p>
        <Button className="gap-1.5" onClick={() => setEditando("novo")} data-testid="campo-novo">
          <Plus className="h-4 w-4" strokeWidth={1.5} />
          Novo campo
        </Button>
      </div>

      {campos.length === 0 ? (
        <EmptyState
          icon={ListPlus}
          title="Nenhum campo personalizado"
          description="Crie os dados que só a sua empresa usa, como série do aluno, número de funcionários ou prazo do contrato."
        />
      ) : (
        <ul className="via-card divide-y !px-0 !py-1" style={{ borderColor: "var(--via-border)" }}>
          {campos.map((campo, indice) => {
            const opcoes = opcoesDoCampo(campo.options);
            return (
              <li key={campo.id} className="flex flex-wrap items-center gap-3 px-4 py-3" data-testid={`campo-${campo.field_key}`}>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>
                    {campo.field_label}
                  </p>
                  <p className="truncate text-[13px]" style={{ color: "var(--via-text-muted)" }}>
                    {[rotuloDoTipo(campo.field_type), campo.is_required ? "obrigatório" : null, opcoes.length ? opcoes.join(", ") : null]
                      .filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost" size="icon" aria-label={`Subir ${campo.field_label}`}
                    disabled={indice === 0 || reordenar.isPending} onClick={() => mover(indice, -1)}
                  >
                    <ArrowUp className="h-4 w-4" strokeWidth={1.5} />
                  </Button>
                  <Button
                    variant="ghost" size="icon" aria-label={`Descer ${campo.field_label}`}
                    disabled={indice === campos.length - 1 || reordenar.isPending} onClick={() => mover(indice, 1)}
                  >
                    <ArrowDown className="h-4 w-4" strokeWidth={1.5} />
                  </Button>
                  <Button variant="ghost" size="icon" aria-label={`Editar ${campo.field_label}`} onClick={() => setEditando(campo)}>
                    <Pencil className="h-4 w-4" strokeWidth={1.5} />
                  </Button>
                  <Button
                    variant="ghost" size="icon" aria-label={`Remover ${campo.field_label}`}
                    onClick={() => setRemovendo(campo)} data-testid="campo-remover"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editando && (
        <CustomFieldDialog
          entidade={entidade}
          campo={editando === "novo" ? null : editando}
          existentes={campos}
          proximaOrdem={proximaOrdem}
          onFechar={() => setEditando(null)}
        />
      )}

      <AlertDialog open={!!removendo} onOpenChange={(aberto) => !aberto && setRemovendo(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover o campo "{removendo?.field_label}"?</AlertDialogTitle>
            <AlertDialogDescription>
              O campo some dos formulários e das fichas. O que já foi preenchido continua guardado nos registros e
              volta a aparecer se você criar um campo com o mesmo nome.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmarRemocao} data-testid="campo-remover-confirmar">Remover</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
