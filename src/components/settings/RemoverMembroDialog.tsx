import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { TeamMember } from "@/hooks/useTeamManagement";

type Props = {
  /** Quem será removido; null fecha o diálogo. */
  membro: TeamMember | null;
  herdeiros: readonly TeamMember[];
  isRemovendo: boolean;
  onConfirmar: (herdeiroId: string) => void;
  onFechar: () => void;
};

/**
 * Remover apaga a conta de vez. O custo e o destino da carteira ficam escritos
 * antes do clique, e sem escolher o herdeiro o botão não libera.
 */
export function RemoverMembroDialog({ membro, herdeiros, isRemovendo, onConfirmar, onFechar }: Props) {
  const [herdeiroId, setHerdeiroId] = useState("");
  const nome = membro?.full_name || membro?.email || "este usuário";

  return (
    <Dialog open={!!membro} onOpenChange={(aberto) => !aberto && !isRemovendo && onFechar()}>
      <DialogContent data-testid="remover-membro-dialog">
        <DialogHeader>
          <DialogTitle>Remover {nome}?</DialogTitle>
          <DialogDescription>
            A conta é apagada e não dá para desfazer. Os contatos, empresas, negócios, compromissos e
            conversas de {nome} passam para a pessoa que você escolher. O histórico continua no CRM. As metas
            individuais, as notificações e as conexões pessoais de e-mail e calendário dessa conta são apagadas.
          </DialogDescription>
        </DialogHeader>

        {herdeiros.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--via-text-body)" }}>
            Não há outro usuário ativo para ficar com a carteira. Convide ou reative alguém antes de remover.
          </p>
        ) : (
          <div className="space-y-2">
            <Label htmlFor="remover-membro-herdeiro">Quem fica com a carteira</Label>
            <Select value={herdeiroId} onValueChange={setHerdeiroId}>
              <SelectTrigger id="remover-membro-herdeiro" data-testid="remover-membro-herdeiro">
                <SelectValue placeholder="Escolha uma pessoa" />
              </SelectTrigger>
              <SelectContent>
                {herdeiros.map((h) => (
                  <SelectItem key={h.id} value={h.id}>{h.full_name || h.email}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar} disabled={isRemovendo}>Cancelar</Button>
          <Button
            type="button"
            variant="destructive"
            disabled={!herdeiroId || isRemovendo}
            onClick={() => onConfirmar(herdeiroId)}
            data-testid="remover-membro-confirmar"
          >
            {isRemovendo ? "Removendo..." : "Remover usuário"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
