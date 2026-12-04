import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  ArrowRight, Bot, Building2, CheckCheck, Download, MessageCircle, Printer, UserRound, } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PageTitle } from "@/components/layout/PageTitle";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { ErrorState } from "@/components/ErrorState";
import { ChartCard, KPI, SemDados, StatRow } from "@/components/dashboard/PainelCards";
import { FaltaConfigurar } from "@/components/dashboard/FaltaConfigurar";
import { Kpi, KpiRow, formatarCompacto } from "@/components/patterns/Metricas";
import { NpsCard } from "@/components/dashboard/NpsCard";
import { SlaCard } from "@/components/dashboard/SlaCard";
import { ChannelBadge, channelMeta } from "@/components/whatsapp/ChannelBadge";
import { useAuth } from "@/hooks/useAuth";
import { useReports } from "@/hooks/useReports";
import { useAiForecast } from "@/hooks/useDealPrediction";
import { useNpsReport } from "@/hooks/useNps";
import { useSlaReport } from "@/hooks/useSlaReport";
import { useOrgMemberNames, useOrgMembers } from "@/hooks/useOrgMembers";
import { useActiveChannels } from "@/hooks/useActiveChannels";
import { VIA, VIA_CHART_COLORS } from "@/lib/via-colors";
import { downloadCsv, toCsv } from "@/lib/csv";
import { formatCurrency } from "@/lib/format";
import { useCorNoTema } from "@/lib/corNoTema";

const ALL = "__all__";
const TODO_PERIODO = "tudo";
const UM_DIA_MS = 86_400_000;
const PERIODS = [
  { value: TODO_PERIODO, label: "Todo o período" },
  { value: "7", label: "Últimos 7 dias" },
  { value: "30", label: "Últimos 30 dias" },
  { value: "90", label: "Últimos 90 dias" },
  { value: "365", label: "Último ano" },
];

/**
 * Painel único do CRM. Dashboard e Relatórios eram duas telas com os mesmos
 * números (contatos/leads, forecast, receita, atendimento); juntaram em uma, com
 * os filtros de Relatórios e cada métrica aparecendo uma vez só. /reports
 * redireciona para cá.
 */
export default function DashboardPage() {
  const corNoTema = useCorNoTema();
  const { profile, carteiraRestrita } = useAuth();
  const { data: members } = useOrgMembers();
  // Só os canais conectados aparecem no filtro: canal sem conexão não dá resultado.
  const { channels: canaisConectados } = useActiveChannels();
  const [period, setPeriod] = useState(TODO_PERIODO);
  const [owner, setOwner] = useState(ALL);
  const [channel, setChannel] = useState(ALL);
  const [origemPorCampanha, setOrigemPorCampanha] = useState(false);

  const filters = useMemo(() => {
    // "to" um dia à frente: o que entrou hoje, depois de abrir a tela, também conta.
    const to = new Date(Date.now() + UM_DIA_MS);
    const from = period === TODO_PERIODO ? new Date(0) : new Date(Date.now() - Number(period) * UM_DIA_MS);
    return {
      from: from.toISOString(),
      to: to.toISOString(),
      ownerId: owner === ALL ? null : owner,
      channel: channel === ALL ? null : channel,
    };
  }, [period, owner, channel]);

  const { data, isLoading, error } = useReports(filters);
  const { data: sla } = useSlaReport(filters);
  const { data: aiForecast } = useAiForecast();
  const { data: nps } = useNpsReport(filters);
  const nomes = useOrgMemberNames();

  const filtrado = period !== TODO_PERIODO || owner !== ALL || channel !== ALL;

  const exportCsv = () => {
    if (!data) return;
    downloadCsv(
      "relatorio-deals-por-etapa.csv",
      toCsv(["Etapa", "Quantidade", "Valor"], data.deals.byStage.map((s) => [s.stage, s.count, s.value])),
    );
    toast.success("CSV exportado.");
  };

  // Campanha = utm_campaign (título do anúncio no clique para o WhatsApp, ou o
  // valor do formulário). Sem campanha no período, volta para a origem sozinho.
  const porCampanha = origemPorCampanha && (data?.leads.byCampaign.length ?? 0) > 0;
  const serieDeLeads = porCampanha ? (data?.leads.byCampaign ?? []) : (data?.leads.bySource ?? []);

  return (
    <AppShell>
      {/* Sem dado, o Dashboard aparece zerado (pedido de 30/10/2026): o que falta
          configurar fica no card "Falta configurar", não numa home à parte. */}
      <div className="space-y-6">
        {/* DS SUBIDO: eyebrow do grupo, título sem ícone nem selo de papel (o papel
            não muda o que a pessoa vê aqui), descrição de uma linha, filtros à direita. */}
        <PageTitle
          eyebrow="Analytics"
          title="Dashboard"
          description={`Bem-vindo${profile?.full_name ? `, ${profile.full_name}` : ""}. Aqui está o panorama do seu CRM.`}
          actions={
          <div className="flex flex-wrap gap-2">
            <Select value={period} onValueChange={setPeriod}>
              <SelectTrigger className="w-40" data-testid="reports-period" aria-label="Período"><SelectValue /></SelectTrigger>
              <SelectContent>
                {PERIODS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
              </SelectContent>
            </Select>
            {!carteiraRestrita && (
              <Select value={owner} onValueChange={setOwner}>
                <SelectTrigger className="w-44" aria-label="Filtrar por responsável"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todos os usuários</SelectItem>
                  {(members ?? []).map((m) => <SelectItem key={m.id} value={m.id}>{m.full_name}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
            <Select value={channel} onValueChange={setChannel}>
              <SelectTrigger className="w-40" data-testid="reports-channel" aria-label="Filtrar por canal"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todos os canais</SelectItem>
                {canaisConectados.map((ch) => <SelectItem key={ch} value={ch}>{channelMeta(ch).label}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={exportCsv} className="gap-1.5">
              <Download className="h-4 w-4" strokeWidth={1.5} />
              CSV
            </Button>
            <Button variant="outline" onClick={() => window.print()} className="gap-1.5">
              <Printer className="h-4 w-4" strokeWidth={1.5} />
              PDF
            </Button>
          </div>
          }
        />

        <FaltaConfigurar />

        {error && <ErrorState title="Não foi possível carregar o painel" error={error} />}

        {isLoading || !data ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}
            </div>
            <Skeleton className="h-72 w-full" />
          </div>
        ) : (
          <>
            {/* DS SUBIDO (auditoria 29/10, M2): KPI sem ícone decorativo; o
                primeiro é o North Star (receita ganha), em destaque. */}
            <KpiRow>
              <Kpi
                destaque
                label="Receita ganha"
                value={formatarCompacto(data.deals.wonValue)}
                detalhe={data.deals.won === 1 ? "1 negócio ganho" : `${data.deals.won} negócios ganhos`}
              />
              <Kpi label="Em aberto (previsão)" value={formatarCompacto(data.deals.forecast)} />
              <Kpi label="Negócios abertos" value={String(data.deals.open)} />
              <Kpi label={filtrado ? "Leads no período" : "Contatos"} value={String(data.leads.total)} />
            </KpiRow>

            <>
                {/* Previsão ponderada pela IA (Parte 3 do Sprint 10B). */}
                {aiForecast && aiForecast.covered > 0 && (
                  <div className="via-card flex flex-wrap items-baseline justify-between gap-2 p-4" data-testid="ai-forecast">
                    <div>
                      <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>Previsão ponderada pela IA</p>
                      <p className="text-2xl font-semibold tabular-nums" style={{ color: "var(--via-text-primary)" }}>
                        {formatCurrency(aiForecast.weighted)}
                      </p>
                    </div>
                    <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>
                      Soma de valor × probabilidade de fechamento dos negócios abertos. {aiForecast.covered} de{" "}
                      {aiForecast.open} negócio(s) com previsão calculada; a previsão é gerada quando o negócio é aberto na tela.
                    </p>
                  </div>
                )}

                <div className="grid gap-4 lg:grid-cols-3">
                  <div className="lg:col-span-2">
                    <ChartCard title="Negócios por etapa">
                      {data.deals.byStage.length === 0 ? (
                        <SemDados>Sem negócios no período.</SemDados>
                      ) : (
                        <ResponsiveContainer width="100%" height={280}>
                          <BarChart data={data.deals.byStage}>
                            <XAxis dataKey="stage" tick={{ fontSize: 12, fill: VIA.gray500 }} />
                            <YAxis tick={{ fontSize: 12, fill: VIA.gray500 }} allowDecimals={false} />
                            <Tooltip
                              formatter={(v: number, _n, p) =>
                                [`${v} (${formatCurrency((p?.payload as { value?: number })?.value ?? 0)})`, "Negócios"]
                              }
                            />
                            <Bar dataKey="count" name="Negócios" radius={[4, 4, 0, 0]}>
                              {data.deals.byStage.map((s, i) => <Cell key={i} fill={corNoTema(s.color)} />)}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      )}
                    </ChartCard>
                  </div>

                  <ChartCard title="Atendimento">
                    <div className="flex-1 divide-y" style={{ borderColor: "var(--via-border)" }} data-testid="painel-atendimento">
                      <StatRow label="Conversas" value={data.conversations.total} icon={MessageCircle} />
                      <StatRow label="Em aberto" value={data.conversations.open} icon={MessageCircle} />
                      <StatRow label="IA ativa" value={data.conversations.ai} icon={Bot} />
                      <StatRow label="Com humano" value={data.conversations.human} icon={UserRound} />
                      <StatRow label="Encerradas" value={data.conversations.closed} icon={CheckCheck} />
                    </div>
                    <Button asChild variant="outline" size="sm" className="mt-4 w-full gap-1.5">
                      <Link to="/whatsapp">
                        Abrir atendimento <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                      </Link>
                    </Button>
                  </ChartCard>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <ChartCard title={porCampanha ? "Leads por anúncio ou campanha" : "Leads por origem"}>
                    {/* Campanha vem do utm_campaign (anúncio do WhatsApp ou formulário);
                        o botão só aparece quando há pelo menos uma. */}
                    {data.leads.byCampaign.length > 0 && (
                      <div className="mb-2 flex justify-end">
                        <Button variant="ghost" size="sm" onClick={() => setOrigemPorCampanha((v) => !v)} aria-pressed={porCampanha}
                          data-testid="leads-por-campanha">
                          Por campanha
                        </Button>
                      </div>
                    )}
                    {serieDeLeads.length === 0 ? (
                      <SemDados>Sem leads no período.</SemDados>
                    ) : (
                      <ResponsiveContainer width="100%" height={260}>
                        <BarChart data={serieDeLeads} layout="vertical">
                          <XAxis type="number" tick={{ fontSize: 12, fill: VIA.gray500 }} allowDecimals={false} />
                          <YAxis type="category" dataKey={porCampanha ? "campaign" : "source"} width={140} tick={{ fontSize: 12, fill: VIA.gray500 }} />
                          <Tooltip />
                          <Bar dataKey="count" name="Leads" radius={[0, 4, 4, 0]}>
                            {serieDeLeads.map((_, i) => <Cell key={i} fill={corNoTema(VIA_CHART_COLORS[i % VIA_CHART_COLORS.length])} />)}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </ChartCard>

                  <ChartCard title="Conversas e conversão por canal">
                    <ConversaoPorCanal conversao={data.conversion} />
                  </ChartCard>
                </div>

                {nps && nps.surveysSent > 0 && <NpsCard nps={nps} nomes={nomes} />}
                {sla && <SlaCard sla={sla} nomes={nomes} />}
            </>
          </>
        )}
      </div>
    </AppShell>
  );
}

/**
 * Conversas, negócios e taxa por canal numa tabela só (antes o número de
 * conversas por canal aparecia também num gráfico à parte).
 */
function ConversaoPorCanal({ conversao }: { conversao: NonNullable<ReturnType<typeof useReports>["data"]>["conversion"] }) {
  if (conversao.byChannel.length === 0) return <SemDados>Sem conversas no período.</SemDados>;
  const borda = { borderColor: "var(--via-border)" };
  return (
    <div className="space-y-2">
      {conversao.bestChannel && (
        <p className="text-xs" style={{ color: "var(--via-text-body)" }}>
          Melhor conversão: <strong>{channelMeta(conversao.bestChannel).label}</strong>
        </p>
      )}
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b" style={borda}>
            <th className="py-1.5 text-left font-medium">Canal</th>
            <th className="py-1.5 text-right font-medium">Conversas</th>
            <th className="py-1.5 text-right font-medium">Negócios</th>
            <th className="py-1.5 text-right font-medium">Taxa</th>
          </tr>
        </thead>
        <tbody>
          {conversao.byChannel.map((c) => (
            <tr key={c.channel} className="border-b" style={borda}>
              <td className="py-1.5">
                <span className="flex items-center gap-1.5">
                  <ChannelBadge channel={c.channel} />
                  {channelMeta(c.channel).label}
                </span>
              </td>
              <td className="py-1.5 text-right tabular-nums">{c.conversations}</td>
              <td className="py-1.5 text-right tabular-nums">{c.deals}</td>
              <td
                className="py-1.5 text-right font-medium tabular-nums"
                style={{ color: c.channel === conversao.bestChannel ? "var(--via-text-primary)" : "var(--via-text-primary)" }}
              >
                {c.rate.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>
        Conta negócios do período cujo contato conversou pelo canal. Um contato que falou por dois canais
        aparece nos dois: a leitura é "qual canal participou de negócios", não atribuição exclusiva. O
        destaque exige ao menos 5 conversas, para uma única conversa convertida não virar 100%.
      </p>
    </div>
  );
}
