import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatarQuando, linkDaSala, textoDoConvite } from "@/lib/sala";

function CampoCopiavel({ id, rotulo, valor, testId }: { id: string; rotulo: string; valor: string; testId: string }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(valor);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      toast.error("Não deu para copiar. Selecione o texto e copie à mão.");
    }
  };
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{rotulo}</Label>
      <div className="flex gap-2">
        <Input id={id} readOnly value={valor} onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" data-testid={testId} />
        <Button type="button" variant="outline" size="icon" onClick={copiar} aria-label={`Copiar ${rotulo.toLowerCase()}`} data-testid={`${testId}-copiar`}>
          {copiado ? <Check className="h-4 w-4" strokeWidth={1.5} /> : <Copy className="h-4 w-4" strokeWidth={1.5} />}
        </Button>
      </div>
    </div>
  );
}

/**
 * Os dois links da sala, logo depois de criar (ou de gerar um convite novo). O
 * link do convidado aparece UMA vez: o servidor guarda só o hash, então quem
 * fechar sem copiar gera outro em "Novo convite".
 */
export function ConviteDaSalaDialog({ aberto, aoFechar, roomId, titulo, linkDoConvidado, quando, expiraEm }: {
  aberto: boolean;
  aoFechar: () => void;
  roomId: string;
  titulo: string;
  linkDoConvidado: string;
  quando?: string | null;
  expiraEm?: string | null;
}) {
  const linkAnfitriao = `${window.location.origin}${linkDaSala(roomId)}`;
  const validade = formatarQuando(expiraEm);
  return (
    <Dialog open={aberto} onOpenChange={(v) => { if (!v) aoFechar(); }}>
      <DialogContent data-testid="convite-dialog">
        <DialogHeader>
          <DialogTitle>Sala do CRM pronta</DialogTitle>
          <DialogDescription>
            Mande o link do convidado para o cliente: ele entra pelo navegador, sem conta, e espera você admitir.
            {validade ? ` O convite vale até ${validade}.` : ""} Copie agora: este link não é mostrado de novo.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <CampoCopiavel id="convite-link" rotulo="Link do convidado" valor={linkDoConvidado} testId="convite-link" />
          <CampoCopiavel id="convite-texto" rotulo="Mensagem pronta" valor={textoDoConvite(titulo, linkDoConvidado, formatarQuando(quando))} testId="convite-texto" />
          <CampoCopiavel id="convite-anfitriao" rotulo="Seu link (anfitrião e equipe)" valor={linkAnfitriao} testId="convite-anfitriao" />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={aoFechar}>Fechar</Button>
          <Button asChild>
            <Link to={linkDaSala(roomId)} className="gap-1.5" data-testid="convite-abrir-sala">
              <ExternalLink className="h-4 w-4" strokeWidth={1.5} /> Abrir a sala
            </Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
