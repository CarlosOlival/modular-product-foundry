import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRight, Ban, Plus, Send, XCircle } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { SampleFlag } from "@/components/patterns/Estados";
import { PageSkeleton } from "@/components/PageSkeleton";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { useSearchParams } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CampaignFormDialog } from "@/components/campaigns/CampaignFormDialog";
import { TemplatesTab } from "@/components/campaigns/TemplatesTab";
import { ChannelBadge } from "@/components/whatsapp/ChannelBadge";
import { PROVIDER_LABEL, type CampaignProvider } from "@/lib/campaign-channels";
import { useWhatsAppSetup } from "@/hooks/useWhatsAppConfig";
import {
  CAMPAIGN_STATUS_LABEL, useCampaigns, useCancelCampaign, useSendCampaign,
} from "@/hooks/useCampaigns";
import { StatusPill, type TomStatus } from "@/components/StatusPill";
import { formatDate, formatDateTime } from "@/lib/format";

const TOM_DA_CAMPANHA: Record<string, TomStatus> = {
  draft: "neutro",
  scheduled: "suave",
  sending: "suave",
  paused: "neutro",
  completed: "forte",
  cancelled: "neutro",
};

function StatusBadge({ status }: { status: string }) {
  return <StatusPill tom={TOM_DA_CAMPANHA[status] ?? "neutro"}>{CAMPAIGN_STATUS_LABEL[status] ?? status}</StatusPill>;
}

export default function CampaignsPage() {
  // Aba pela URL: IA > Abordagem ativa manda direto para os templates.
  const [params, setParams] = useSearchParams();
  const abaAtiva = params.get("tab") === "templates" ? "templates" : "campaigns";
  const trocarAba = (valor: string) => {
    const proximos = new URLSearchParams(params);
    if (valor === "templates") proximos.set("tab", "templates");
    else proximos.delete("tab");
    setParams(proximos, { replace: true });
  };
  const { data: setup, isLoading: loadingSetup } = useWhatsAppSetup();
  const { data: campaigns, isLoading } = useCampaigns();
  const sendCampaign = useSendCampaign();
  const cancelCampaign = useCancelCampaign();
  const [formOpen, setFormOpen] = useState(false);

  // Campanhas dependem de ter um provedor oficial CONFIGURADO — não do provedor
  // "principal" da org. Uma org em Evolution para atendimento pode ter Zernio
  // conectado só para campanhas, e nesse caso a tela deve abrir.
  const activeProviders = {
    meta: !!setup?.meta,
    zernio: !!setup?.zernio,
  };
  const canRunCampaigns = activeProviders.meta || activeProviders.zernio;
  // Modo Demonstração: sem provedor oficial, a tela mostra as campanhas de
  // exemplo (só leitura). Criar e disparar continuam exigindo o provedor.
  const soExemplos = !canRunCampaigns && (campaigns ?? []).some((c) => c.is_demo);

  // Título e descrição vêm da aba de Configurações (TAB_META em SettingsPage):
  // aqui só a ação. Campanhas virou aba em 17/09/2026, junto com a Biblioteca.
  const header = canRunCampaigns ? (
    <div className="flex justify-end">
      <Button onClick={() => setFormOpen(true)} className="gap-1.5">
        <Plus className="h-4 w-4" strokeWidth={1.5} />
        Nova campanha
      </Button>
    </div>
  ) : null;

  if (loadingSetup || (!canRunCampaigns && isLoading)) {
    return <PageSkeleton />;
  }

  // Evolution (ou sem provedor): campanhas em massa bloqueadas.
  if (!canRunCampaigns && !soExemplos) {
    return (
      <>
        <div className="space-y-6">
          {header}
          {/* EmptyState em vez de card estreito (max-w-xl mx-auto): mesma
              largura dos estados vazios do resto da plataforma. A saída do
              bloqueio agora é um link, não uma instrução para navegar à mão. */}
          <div data-testid="campaigns-blocked">
          <EmptyState
            icon={Ban}
            title="Campanhas exigem um provedor oficial"
            description={
              <>
                O envio de mensagens em massa só é permitido pela WhatsApp Business Platform oficial.
                A Evolution API conecta um número comum, sujeito a bloqueios por spam: por isso
                campanhas ficam indisponíveis nesse modo.
              </>
            }
            action={
              <Button asChild variant="outline" className="gap-1.5">
                <Link to="/settings/integrations?integration=channels" data-testid="campaigns-blocked-link">
                  Configurar canais
                  <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                </Link>
              </Button>
            }
          />
          </div>
        </div>
      </>
    );
  }

  const handleSend = async (id: string) => {
    try {
      await sendCampaign.mutateAsync(id);
      toast.success("Disparo iniciado.");
    } catch (error) {
      toast.error(mensagemDeErro(error, "disparar a campanha"));
    }
  };

  const handleCancel = async (id: string) => {
    try {
      await cancelCampaign.mutateAsync(id);
      toast.success("Campanha cancelada.");
    } catch (error) {
      toast.error(mensagemDeErro(error, "cancelar a campanha"));
    }
  };

  return (
    <>
      <div className="space-y-6">
        {header}

        {soExemplos && (
          <SampleFlag
            acao={
              <Link to="/settings/integrations?integration=channels" className="font-medium underline">
                Conectar um provedor oficial para disparar
              </Link>
            }
          />
        )}

        <Tabs value={soExemplos ? "campaigns" : abaAtiva} onValueChange={trocarAba} className="space-y-4">
          <TabsList>
            <TabsTrigger value="campaigns">Campanhas</TabsTrigger>
            {!soExemplos && <TabsTrigger value="templates">Templates</TabsTrigger>}
          </TabsList>

          {!soExemplos && <TabsContent value="templates"><TemplatesTab /></TabsContent>}

          <TabsContent value="campaigns">
        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : (campaigns ?? []).length === 0 ? (
          <div className="via-card p-10 text-center">
            <Send className="mx-auto mb-3 h-7 w-7" strokeWidth={1.5} style={{ color: "var(--via-text-muted)" }} />
            <p className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>Nenhuma campanha ainda</p>
            <p className="mb-4 text-sm" style={{ color: "var(--via-text-muted)" }}>
              Crie uma campanha para enviar uma mensagem em massa aos seus contatos.
            </p>
            <Button onClick={() => setFormOpen(true)}>Criar primeira campanha</Button>
          </div>
        ) : (
          <div className="via-card overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Canal</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Destinatários</TableHead>
                  <TableHead className="text-right">Enviadas</TableHead>
                  <TableHead>Agendamento</TableHead>
                  <TableHead className="w-32" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {(campaigns ?? []).map((campaign) => (
                  <TableRow key={campaign.id}>
                    <TableCell className="font-medium">{campaign.name}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <ChannelBadge channel={campaign.channel} showLabel />
                        <span className="text-xs" style={{ color: "var(--via-text-muted)" }}>
                          {PROVIDER_LABEL[campaign.provider as CampaignProvider] ?? campaign.provider}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell><StatusBadge status={campaign.status} /></TableCell>
                    <TableCell className="text-right tabular-nums">{campaign.total_recipients}</TableCell>
                    <TableCell className="text-right tabular-nums">{campaign.sent_count}</TableCell>
                    <TableCell style={{ color: "var(--via-text-muted)" }}>
                      {campaign.status === "scheduled" && campaign.scheduled_at
                        ? `Agendada para ${formatDateTime(campaign.scheduled_at)}`
                        : formatDate(campaign.scheduled_at)}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        {!campaign.is_demo && (campaign.status === "draft" || campaign.status === "scheduled" || campaign.status === "paused") && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1.5"
                              onClick={() => handleSend(campaign.id)}
                              disabled={sendCampaign.isPending}
                            >
                              <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
                              Disparar
                            </Button>
                            <Button size="icon" variant="ghost" onClick={() => handleCancel(campaign.id)} aria-label="Cancelar">
                              <XCircle className="h-4 w-4" strokeWidth={1.5} />
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
          </TabsContent>
        </Tabs>
      </div>

      <CampaignFormDialog open={formOpen} onOpenChange={setFormOpen} activeProviders={activeProviders} />
    </>
  );
}
