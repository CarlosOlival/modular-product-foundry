import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PageTitle } from "@/components/layout/PageTitle";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { ErrorState } from "@/components/ErrorState";
import { DealsKanban } from "@/components/deals/DealsKanban";
import { DealsList } from "@/components/deals/DealsList";
import { DealFormDialog } from "@/components/deals/DealFormDialog";
import { DealPreviewDrawer } from "@/components/deals/DealPreviewDrawer";
import { useDeals, useStages, type Deal } from "@/hooks/useDeals";
import { useOrgMembers } from "@/hooks/useOrgMembers";
import { useFunilAtivo } from "@/hooks/usePipelines";
import { negociosDoFunil } from "@/lib/funis";
import { useAuth } from "@/hooks/useAuth";

const ALL = "__all__";

export default function DealsPage() {
  const { data: todos, isLoading, error } = useDeals();
  const [params] = useSearchParams();
  const { funis, funilId, padraoId, escolher } = useFunilAtivo(params.get("funil"));
  const { data: stages } = useStages(funilId);
  // Kanban e lista mostram um funil por vez.
  const deals = useMemo(() => negociosDoFunil(todos ?? [], funilId, padraoId), [todos, funilId, padraoId]);
  const { data: members } = useOrgMembers();
  const { carteiraRestrita } = useAuth();

  // Só o id: o resumo mostra sempre a versão atual do negócio. Com a cópia do
  // clique, marcar como ganho pelo menu deixava o resumo dizendo "aberto".
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = (todos ?? []).find((d) => d.id === selectedId) ?? null;
  const setSelected = (deal: Deal | null) => setSelectedId(deal?.id ?? null);
  const [editing, setEditing] = useState<Deal | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [createStageId, setCreateStageId] = useState<string | null>(null);

  // Filtros da vista de lista.
  const [stageFilter, setStageFilter] = useState<string>(ALL);
  const [ownerFilter, setOwnerFilter] = useState<string>(ALL);
  const [statusFilter, setStatusFilter] = useState<string>(ALL);

  const filtered = useMemo(() => {
    return deals.filter((deal) => {
      if (stageFilter !== ALL && deal.stage_id !== stageFilter) return false;
      if (ownerFilter !== ALL && deal.owner_id !== ownerFilter) return false;
      if (statusFilter !== ALL && deal.status !== statusFilter) return false;
      return true;
    });
  }, [deals, stageFilter, ownerFilter, statusFilter]);

  const isFiltered = stageFilter !== ALL || ownerFilter !== ALL || statusFilter !== ALL;

  const openCreate = (stageId?: string) => {
    setEditing(null);
    setCreateStageId(stageId ?? null);
    setFormOpen(true);
  };

  const openEdit = (deal: Deal) => {
    setEditing(deal);
    setCreateStageId(null);
    setFormOpen(true);
    setSelected(null);
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <PageTitle
          eyebrow="CRM"
          title="Negócios"
          description="Cada oportunidade no funil, com valor, etapa e próximo passo."
          actions={
            <>
              {funis.length > 1 && (
                <Select
                  value={funilId ?? ""}
                  onValueChange={(id) => { escolher(id); setStageFilter(ALL); }}
                >
                  <SelectTrigger className="w-56" aria-label="Funil" data-testid="deals-funil">
                    <SelectValue placeholder="Funil" />
                  </SelectTrigger>
                  <SelectContent>
                    {funis.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              )}
              <Button onClick={() => openCreate()} className="gap-1.5" data-testid="deal-new">
                <Plus className="h-4 w-4" strokeWidth={1.5} />
                Novo negócio
              </Button>
            </>
          }
        />

        {error && (
          <ErrorState
            title="Não foi possível carregar os negócios"
            error={error}
            contexto="carregar os negócios"
          />
        )}

        <Tabs defaultValue="kanban">
          <TabsList>
            <TabsTrigger value="kanban">Kanban</TabsTrigger>
            <TabsTrigger value="list">Lista</TabsTrigger>
          </TabsList>

          <TabsContent value="kanban" className="pt-4">
            <DealsKanban
              pipelineId={funilId}
              deals={deals}
              isLoading={isLoading}
              onSelect={setSelected}
              onCreate={openCreate}
            />
          </TabsContent>

          <TabsContent value="list" className="space-y-4 pt-4">
            <div className="flex flex-wrap gap-2">
              <Select value={stageFilter} onValueChange={setStageFilter}>
                <SelectTrigger className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todas as etapas</SelectItem>
                  {(stages ?? []).map((stage) => (
                    <SelectItem key={stage.id} value={stage.id}>{stage.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!carteiraRestrita && (
                <Select value={ownerFilter} onValueChange={setOwnerFilter}>
                  <SelectTrigger className="w-44" aria-label="Filtrar por responsável">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>Todos os usuários</SelectItem>
                    {(members ?? []).map((member) => (
                      <SelectItem key={member.id} value={member.id}>{member.full_name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todos os status</SelectItem>
                  <SelectItem value="open">Em aberto</SelectItem>
                  <SelectItem value="won">Ganho</SelectItem>
                  <SelectItem value="lost">Perdido</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <DealsList
              deals={filtered}
              isLoading={isLoading}
              isFiltered={isFiltered}
              onSelect={setSelected}
              onEdit={openEdit}
              onCreate={() => openCreate()}
            />
          </TabsContent>
        </Tabs>
      </div>

      <DealPreviewDrawer
        deal={selected}
        onOpenChange={(open) => !open && setSelected(null)}
        onEdit={openEdit}
      />
      <DealFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        deal={editing}
        defaultStageId={createStageId}
        defaultPipelineId={funilId}
      />
    </AppShell>
  );
}
