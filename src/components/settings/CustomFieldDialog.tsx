import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useSaveCustomField } from "@/hooks/useCustomFields";
import {
  TIPOS_DE_CAMPO, motivoDaDefinicao, opcoesDoCampo,
  type DefinicaoDoCampo, type EntidadeDoCampo, type TipoDoCampo,
} from "@/lib/camposPersonalizados";
import { mensagemDeErro } from "@/lib/mensagemDeErro";

type Props = {
  entidade: EntidadeDoCampo;
  /** Campo em edição; null para criar. */
  campo: DefinicaoDoCampo | null;
  existentes: readonly DefinicaoDoCampo[];
  proximaOrdem: number;
  onFechar: () => void;
};

const linhasDe = (texto: string): string[] => texto.split("\n").map((l) => l.trim()).filter(Boolean);

/** Criar ou editar um campo personalizado. Montado só enquanto aberto: o estado nasce do campo. */
export function CustomFieldDialog({ entidade, campo, existentes, proximaOrdem, onFechar }: Props) {
  const salvar = useSaveCustomField(entidade);
  const [rotulo, setRotulo] = useState(campo?.field_label ?? "");
  const [tipo, setTipo] = useState<TipoDoCampo>((campo?.field_type as TipoDoCampo) ?? "text");
  const [opcoes, setOpcoes] = useState(opcoesDoCampo(campo?.options).join("\n"));
  const [obrigatorio, setObrigatorio] = useState(campo?.is_required ?? false);
  const [tentou, setTentou] = useState(false);

  const comOpcoes = tipo === "select" || tipo === "multi_select";
  const rascunho = { rotulo, tipo, opcoes: comOpcoes ? linhasDe(opcoes) : [] };
  const motivo = motivoDaDefinicao(rascunho, existentes, campo);

  const gravar = async (evento: React.FormEvent) => {
    evento.preventDefault();
    setTentou(true);
    if (motivo) return;
    try {
      await salvar.mutateAsync({ ...rascunho, id: campo?.id, obrigatorio, ordem: campo?.field_order ?? proximaOrdem });
      toast.success(campo ? "Campo atualizado." : "Campo criado.");
      onFechar();
    } catch (e) {
      toast.error(mensagemDeErro(e, "salvar o campo"));
    }
  };

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="max-w-md" data-testid="campo-dialog">
        <form onSubmit={gravar} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{campo ? "Editar campo" : "Novo campo"}</DialogTitle>
            <DialogDescription>
              {campo
                ? "Você pode mudar o nome, as opções e a obrigatoriedade. O tipo não muda, para não perder o que já foi preenchido."
                : "Escolha o nome e o tipo do dado. O tipo não pode ser trocado depois."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="campo-rotulo">Nome do campo</Label>
            <Input id="campo-rotulo" value={rotulo} onChange={(e) => setRotulo(e.target.value)} maxLength={60} autoFocus data-testid="campo-rotulo" />
          </div>

          <div className="space-y-2">
            <Label htmlFor="campo-tipo">Tipo</Label>
            <Select value={tipo} onValueChange={(v) => setTipo(v as TipoDoCampo)} disabled={!!campo}>
              <SelectTrigger id="campo-tipo" data-testid="campo-tipo"><SelectValue /></SelectTrigger>
              <SelectContent>
                {TIPOS_DE_CAMPO.map((t) => <SelectItem key={t.valor} value={t.valor}>{t.rotulo}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {comOpcoes && (
            <div className="space-y-2">
              <Label htmlFor="campo-opcoes">Opções, uma por linha</Label>
              <Textarea id="campo-opcoes" rows={4} value={opcoes} onChange={(e) => setOpcoes(e.target.value)} data-testid="campo-opcoes" />
            </div>
          )}

          {tipo !== "boolean" && (
            <label className="flex items-center gap-2 text-sm" style={{ color: "var(--via-text-body)" }}>
              <Switch checked={obrigatorio} onCheckedChange={setObrigatorio} aria-label="Preenchimento obrigatório" />
              Preenchimento obrigatório
            </label>
          )}

          {tentou && motivo && (
            <p className="flex items-start gap-1.5 text-xs" style={{ color: "var(--via-coral)" }} role="alert">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
              {motivo}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onFechar}>Cancelar</Button>
            <Button type="submit" disabled={salvar.isPending} data-testid="campo-salvar">
              {salvar.isPending ? "Salvando…" : campo ? "Salvar" : "Criar campo"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
