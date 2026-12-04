import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Video } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConviteDaSalaDialog } from "@/components/sala/ConviteDaSalaDialog";
import { useCriarSala, useSalaPronta, type SalaDeReuniao } from "@/hooks/useSala";
import { useModulos } from "@/hooks/useModulos";
import { linkDaSala, linkDoConvidado } from "@/lib/sala";

/**
 * "Criar sala do CRM" na reunião da agenda ou no negócio. Com a sala já criada
 * vira "Abrir sala". Só aparece com o módulo ligado; sem as chaves do LiveKit,
 * explica onde cadastrar em vez de falhar ao entrar.
 */
export function BotaoSalaDoCrm({ appointmentId, dealId, contactId, titulo, quando, salaExistente, size = "sm", variant = "ghost" }: {
  appointmentId?: string | null;
  dealId?: string | null;
  contactId?: string | null;
  titulo?: string;
  /** Início previsto (reunião da agenda), para a mensagem do convite. */
  quando?: string | null;
  salaExistente?: SalaDeReuniao | null;
  size?: "sm" | "default";
  variant?: "ghost" | "outline";
}) {
  const { ligado } = useModulos();
  const pronta = useSalaPronta();
  const criar = useCriarSala();
  const [criada, setCriada] = useState<{ roomId: string; link: string; titulo: string; expiraEm: string | null } | null>(null);

  if (!ligado("sala_reuniao")) return null;

  if (salaExistente) {
    return (
      <Button asChild size={size} variant={variant} className="gap-1.5">
        <Link to={linkDaSala(salaExistente.id)} data-testid="abrir-sala-crm">
          <Video className="h-4 w-4" strokeWidth={1.5} /> Abrir sala
        </Link>
      </Button>
    );
  }

  const criarSala = async () => {
    if (!pronta) {
      toast.error("Cadastre a URL, a API Key e o API Secret do LiveKit em Configurações > Integrações > Sala de reunião.");
      return;
    }
    try {
      const r = await criar.mutateAsync({
        appointmentId, dealId, contactId, title: titulo,
        linkDoConvidado: (token) => linkDoConvidado(window.location.origin, token),
      });
      setCriada({ roomId: r.sala.id, link: r.link, titulo: r.sala.title, expiraEm: r.sala.guest_token_expires_at });
    } catch (e) {
      toast.error(mensagemDeErro(e, "criar a sala"));
    }
  };

  return (
    <>
      <Button size={size} variant={variant} className="gap-1.5" onClick={criarSala} disabled={criar.isPending} data-testid="criar-sala-crm">
        <Video className="h-4 w-4" strokeWidth={1.5} /> {criar.isPending ? "Criando…" : "Criar sala do CRM"}
      </Button>
      {criada && (
        <ConviteDaSalaDialog aberto aoFechar={() => setCriada(null)} roomId={criada.roomId} titulo={criada.titulo}
          linkDoConvidado={criada.link} quando={quando} expiraEm={criada.expiraEm} />
      )}
    </>
  );
}
