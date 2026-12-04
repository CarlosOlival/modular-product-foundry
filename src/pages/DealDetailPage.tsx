import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowLeft, Building2, Calendar, CheckCircle2, Pencil, Percent, User, XCircle, FileText, FileSignature,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PageTitle } from "@/components/layout/PageTitle";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { DealStatusBadge } from "@/components/deals/DealStatusBadge";
import { DealFormDialog } from "@/components/deals/DealFormDialog";
import { DealProductsSection } from "@/components/deals/DealProductsSection";
import { DealQualification } from "@/components/deals/DealQualification";
import { DealActivitiesSection } from "@/components/deals/DealActivitiesSection";
import { DealTimeline } from "@/components/deals/DealTimeline";
import { CamposPersonalizadosView } from "@/components/camposPersonalizados/CamposPersonalizadosView";
import { DealPredictionCard } from "@/components/deals/DealPredictionCard";
import { RequiredFieldsDialog } from "@/components/deals/RequiredFieldsDialog";
import {
  contactName, useDeal, useLossReasons, useMoveDealStage, useStages, useUpdateDeal,
} from "@/hooks/useDeals";
import { usePipelines } from "@/hooks/usePipelines";
import { useOrgMemberNames } from "@/hooks/useOrgMembers";
import { useOrganization } from "@/hooks/useSetup";
import { useCreateActivity } from "@/hooks/useActivities";
import { deveMoverParaProposta, etapaDeProposta, VALIDADE_PADRAO_DIAS } from "@/lib/proposta";
import { useEnviarPropostaFechaMais, useFechaMaisPronto } from "@/hooks/useProposta";
import { formatCurrency, formatDate } from "@/lib/format";
import { missingRequiredFields, parseRequiredFields } from "@/lib/required-fields";
import { PontoDaEtapa } from "@/components/PontoDaEtapa";
import { BotaoSalaDoCrm } from "@/components/sala/BotaoSalaDoCrm";
import { useSalasDoNegocio } from "@/hooks/useSala";

function InfoField({ icon: Icon, label, value }: { icon: typeof User; label: string; value: string | null }) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} style={{ color: "var(--via-text-muted)" }} />
      <div className="min-w-0">
        <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>{label}</p>
        <p className="truncate text-sm" style={{ color: value ? "var(--via-text-primary)" : "var(--via-text-muted)" }}>
          {value || "-"}
        </p>
      </div>
    </div>
  );
}

const NO_REASON = "__none__";

export default function DealDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: deal, isLoading, error } = useDeal(id ?? null);
  // Etapas do funil em que o negócio está: oferecer as do funil padrão trocaria
  // o negócio de funil sem a pessoa perceber.
  const { data: stages } = useStages(deal?.stage?.pipeline_id);
  const { data: funis } = usePipelines();
  const funilDoNegocio = funis && funis.length > 1 ? funis.find((f) => f.id === deal?.stage?.pipeline_id) : undefined;
  const { data: lossReasons } = useLossReasons();
  const ownerNames = useOrgMemberNames();
  const moveStage = useMoveDealStage();
  const updateDeal = useUpdateDeal();
  const criarAtividade = useCreateActivity();
  const { data: org } = useOrganization();
  const fechaMaisPronto = useFechaMaisPronto();
  const enviarFechaMais = useEnviarPropostaFechaMais();
  const { data: salasDoNegocio } = useSalasDoNegocio(id ?? null);
  const salaAberta = salasDoNegocio?.find((s) => s.status !== "ended") ?? null;

  /** Proposta completa no Fecha+: a function manda o negócio e grava o link na linha do tempo. */
  const gerarPropostaNoFechaMais = async () => {
    if (!deal) return;
    try {
      const r = await enviarFechaMais.mutateAsync({ dealId: deal.id });
      if (r.reutilizada) toast.info("Proposta pedida há pouco: abrindo o mesmo link.");
      else toast.success("Proposta gerada no Fecha+. O link está na linha do tempo.");
      window.open(r.public_url, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(mensagemDeErro(err, "gerar a proposta no Fecha+"));
    }
  };

  const [editOpen, setEditOpen] = useState(false);
  const [lostOpen, setLostOpen] = useState(false);
  const [lossReasonId, setLossReasonId] = useState<string>(NO_REASON);
  const [blocked, setBlocked] = useState<{ stageName: string; missing: string[] } | null>(null);

  const handleStageChange = async (stageId: string) => {
    if (!deal) return;
    const stage = stages?.find((s) => s.id === stageId);

    // Mesma regra do Kanban: a etapa de destino pode exigir campos preenchidos.
    if (stage) {
      const missing = missingRequiredFields(parseRequiredFields(stage.required_fields), deal);
      if (missing.length > 0) {
        setBlocked({ stageName: stage.name, missing });
        return;
      }
    }

    try {
      await moveStage.mutateAsync({ id: deal.id, stageId, probability: stage?.win_probability });
    } catch (err) {
      toast.error(
        mensagemDeErro(err, "mover o negócio"),
      );
    }
  };

  /**
   * Proposta simples (recurso 4): registra "Proposta gerada" na linha do tempo,
   * leva o negócio à etapa de proposta (se o funil tiver uma e ele ainda não
   * chegou lá) e abre a página de impressão.
   */
  const gerarProposta = async () => {
    if (!deal) return;
    const validade = org?.proposta_validade_dias ?? VALIDADE_PADRAO_DIAS;
    const avisos: string[] = [];
    // Cada passo falha sozinho: a proposta abre de qualquer jeito e a pessoa
    // fica sabendo o que não aconteceu (tentar de novo duplicaria a nota).
    try {
      await criarAtividade.mutateAsync({
        type: "note",
        title: "Proposta gerada",
        body: `Valor: ${formatCurrency(deal.value, deal.currency)}. Validade: ${validade} dias.`,
        deal_id: deal.id,
        contact_id: deal.contact_id,
        completed_at: new Date().toISOString(),
      });
    } catch (err) {
      console.error("[proposta] registro na linha do tempo", err);
      avisos.push("o registro na linha do tempo falhou");
    }
    const etapa = etapaDeProposta(stages);
    if (etapa && deveMoverParaProposta(deal.stage, etapa)) {
      // Mesma regra do Kanban e do seletor de etapa: campos obrigatórios valem aqui também.
      const faltando = missingRequiredFields(parseRequiredFields(etapa.required_fields), deal);
      if (faltando.length > 0) {
        avisos.push(`a etapa "${etapa.name}" exige ${faltando.join(", ")}, então o negócio não mudou de etapa`);
      } else {
        try {
          await moveStage.mutateAsync({ id: deal.id, stageId: etapa.id, probability: etapa.win_probability });
        } catch (err) {
          console.error("[proposta] mudança de etapa", err);
          avisos.push("a etapa não mudou");
        }
      }
    }
    if (avisos.length > 0) toast.warning(`Proposta aberta, mas ${avisos.join("; ")}.`);
    navigate(`/deals/${deal.id}/proposta`);
  };

  const markWon = async () => {
    if (!deal) return;
    try {
      await updateDeal.mutateAsync({ id: deal.id, status: "won", probability: 100 });
      toast.success("Negócio marcado como ganho.");
    } catch (err) {
      toast.error(mensagemDeErro(err, "atualizar o negócio"));
    }
  };

  const markLost = async () => {
    if (!deal) return;
    try {
      await updateDeal.mutateAsync({
        id: deal.id,
        status: "lost",
        probability: 0,
        loss_reason_id: lossReasonId === NO_REASON ? null : lossReasonId,
      });
      setLostOpen(false);
      setLossReasonId(NO_REASON);
      toast.success("Negócio marcado como perdido.");
    } catch (err) {
      toast.error(mensagemDeErro(err, "atualizar o negócio"));
    }
  };

  const reopen = async () => {
    if (!deal) return;
    try {
      await updateDeal.mutateAsync({ id: deal.id, status: "open", loss_reason_id: null });
      toast.success("Negócio reaberto.");
    } catch (err) {
      toast.error(mensagemDeErro(err, "reabrir o negócio"));
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <Link
          to="/deals"
          className="inline-flex items-center gap-1.5 text-sm"
          style={{ color: "var(--via-text-muted)" }}
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
          Voltar para negócios
        </Link>

        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-9 w-64" />
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-48 w-full" />
          </div>
        ) : error || !deal ? (
          <div className="via-card p-10 text-center">
            <p className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>
              Negócio não encontrado
            </p>
            <p className="mb-4 text-sm" style={{ color: "var(--via-text-muted)" }}>
              {error ? mensagemDeErro(error, "abrir o negócio") : "Ele pode ter sido excluído ou você não tem acesso."}
            </p>
            <Button onClick={() => navigate("/deals")}>Voltar para negócios</Button>
          </div>
        ) : (
          <>
            {/* Cabeçalho */}
            <PageTitle
              eyebrow="Negócio"
              title={deal.title}
              description={
                <span className="inline-flex flex-wrap items-center gap-3">
                  <span className="text-2xl font-semibold tabular-nums" data-testid="deal-value" style={{ color: "var(--via-text-primary)" }}>
                    {formatCurrency(deal.value, deal.currency)}
                  </span>
                  <DealStatusBadge status={deal.status} />
                </span>
              }
              className="mb-0"
              actions={
                <>
                  {deal.status === "open" ? (
                    <>
                      <Button variant="outline" className="gap-1.5" onClick={markWon} disabled={updateDeal.isPending} data-testid="deal-mark-won">
                        <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} />
                        Ganho
                      </Button>
                      <Button variant="outline" className="gap-1.5" onClick={() => setLostOpen(true)} data-testid="deal-mark-lost">
                        <XCircle className="h-4 w-4" strokeWidth={1.5} />
                        Perdido
                      </Button>
                    </>
                  ) : (
                    <Button variant="outline" onClick={reopen} disabled={updateDeal.isPending}>
                      Reabrir
                    </Button>
                  )}
                  {/* Com o Fecha+ conectado, a proposta completa é o caminho principal e a simples fica como alternativa. */}
                  {deal.status === "open" && fechaMaisPronto && (
                    <Button variant="outline" className="gap-1.5" onClick={gerarPropostaNoFechaMais}
                      disabled={enviarFechaMais.isPending} data-testid="deal-gerar-proposta-fechamais">
                      <FileSignature className="h-4 w-4" strokeWidth={1.5} />
                      {enviarFechaMais.isPending ? "Gerando…" : "Gerar proposta no Fecha+"}
                    </Button>
                  )}
                  {deal.status === "open" && (
                    <Button variant={fechaMaisPronto ? "ghost" : "outline"} className="gap-1.5" onClick={gerarProposta}
                      disabled={!stages || criarAtividade.isPending || moveStage.isPending} data-testid="deal-gerar-proposta">
                      <FileText className="h-4 w-4" strokeWidth={1.5} />
                      {fechaMaisPronto ? "Proposta simples (PDF)" : "Gerar proposta"}
                    </Button>
                  )}
                  {deal.status === "open" && (
                    <BotaoSalaDoCrm dealId={deal.id} contactId={deal.contact_id} titulo={`Reunião: ${deal.title}`} salaExistente={salaAberta} variant="outline" size="default" />
                  )}
                  <Button className="gap-1.5" onClick={() => setEditOpen(true)}>
                    <Pencil className="h-4 w-4" strokeWidth={1.5} />
                    Editar
                  </Button>
                </>
              }
            />

            {/* Informações + etapa */}
            <div className="via-card p-5">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <InfoField icon={User} label="Contato" value={contactName(deal.contact)} />
                <InfoField icon={Building2} label="Empresa" value={deal.company?.name ?? null} />
                <InfoField
                  icon={User}
                  label="Responsável"
                  value={deal.owner_id ? ownerNames.get(deal.owner_id) ?? null : null}
                />
                <InfoField icon={Percent} label="Probabilidade da etapa" value={`${deal.probability}%`} />
                <InfoField icon={Calendar} label="Previsão de fechamento" value={formatDate(deal.close_date)} />
              </div>

              <Separator className="my-4" />

              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>
                  Etapa
                </span>
                {funilDoNegocio && (
                  <span className="text-sm" style={{ color: "var(--via-text-muted)" }} data-testid="deal-funil-nome">
                    Funil {funilDoNegocio.name}
                  </span>
                )}
                <Select
                  value={deal.stage_id ?? ""}
                  onValueChange={handleStageChange}
                  disabled={deal.status !== "open"}
                >
                  <SelectTrigger className="w-56" data-testid="deal-stage-select">
                    <SelectValue placeholder="Sem etapa" />
                  </SelectTrigger>
                  <SelectContent>
                    {(stages ?? []).map((stage) => (
                      <SelectItem key={stage.id} value={stage.id}>
                        <span className="inline-flex items-center gap-2">
                          <PontoDaEtapa color={stage.color} />
                          {stage.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Corpo em duas colunas: conteúdo à esquerda, timeline à direita. */}
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="space-y-6 lg:col-span-2">
                <DealPredictionCard deal={deal} />
                <DealProductsSection dealId={deal.id} currency={deal.currency} />
                <DealActivitiesSection dealId={deal.id} contactId={deal.contact_id} />
                <DealQualification deal={deal} />
              </div>
              <div className="space-y-6 lg:col-span-1">
                <CamposPersonalizadosView entidade="deal" customFields={deal.custom_fields} />
                <DealTimeline dealId={deal.id} contactId={deal.contact_id} />
              </div>
            </div>

            <DealFormDialog open={editOpen} onOpenChange={setEditOpen} deal={deal} />

            <RequiredFieldsDialog
              open={!!blocked}
              onOpenChange={(open) => !open && setBlocked(null)}
              stageName={blocked?.stageName ?? ""}
              missing={blocked?.missing ?? []}
            />

            <Dialog open={lostOpen} onOpenChange={setLostOpen}>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Marcar como perdido</DialogTitle>
                  <DialogDescription>
                    Escolha o motivo da perda. Ele alimenta os relatórios de motivos de perda.
                  </DialogDescription>
                </DialogHeader>
                <div className="py-2">
                  <Select value={lossReasonId} onValueChange={setLossReasonId}>
                    <SelectTrigger data-testid="deal-loss-reason">
                      <SelectValue placeholder="Motivo da perda" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_REASON}>Sem motivo específico</SelectItem>
                      {(lossReasons ?? []).map((reason) => (
                        <SelectItem key={reason.id} value={reason.id}>{reason.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setLostOpen(false)}>Cancelar</Button>
                  <Button onClick={markLost} disabled={updateDeal.isPending} data-testid="deal-confirm-lost">
                    Confirmar perda
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        )}
      </div>
    </AppShell>
  );
}
