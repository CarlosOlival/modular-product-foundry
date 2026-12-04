// deno test supabase/functions/_shared/negocio_test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import {
  type EtapaDoFunil, etapasQueAIAPodeUsar, filtroDeNegocioNoFunil, type Funil, garantirNegocioAberto, primeiraEtapaDoFunil, referenciaDoFunil,
  resolverEtapaPorNome, resolverFunil,
} from "./negocio.ts";

// Dois funis com etapas de mesmo nome e mesma posição: o caso que misturava tudo.
const etapas: EtapaDoFunil[] = [
  { id: "v0", name: "Lead", order: 0, pipeline_id: "vendas" },
  { id: "p0", name: "Lead", order: 0, pipeline_id: "pos" },
  { id: "v1", name: "Proposta", order: 1, pipeline_id: "vendas" },
  { id: "p1", name: "Onboarding", order: 1, pipeline_id: "pos" },
  { id: "r0", name: "Proposta", order: 0, pipeline_id: "renovacao" },
];

Deno.test("primeira etapa é a de menor ordem do funil pedido, não da organização", () => {
  assertEquals(primeiraEtapaDoFunil(etapas, "pos")?.id, "p0");
  assertEquals(primeiraEtapaDoFunil(etapas, "renovacao")?.id, "r0");
  assertEquals(primeiraEtapaDoFunil(etapas, "inexistente"), null);
});

Deno.test("nome repetido em dois funis: vale o do funil preferido", () => {
  assertEquals(resolverEtapaPorNome(etapas, " lead ", "pos"), { etapa: etapas[1] });
  assertEquals(resolverEtapaPorNome(etapas, "LEAD", "vendas"), { etapa: etapas[0] });
});

Deno.test("nome que só existe em outro funil: usa quando é único", () => {
  assertEquals(resolverEtapaPorNome(etapas, "Onboarding", "vendas"), { etapa: etapas[3] });
});

Deno.test("nome fora do funil preferido e repetido nos outros: ambíguo, não escolhe", () => {
  assertEquals(resolverEtapaPorNome(etapas, "Proposta", "pos"), { erro: "ambigua" });
});

Deno.test("restrito ao funil: não sai dele nem quando o nome é único fora", () => {
  assertEquals(resolverEtapaPorNome(etapas, "Onboarding", "vendas", { soNoFunil: true }), { erro: "inexistente" });
  assertEquals(resolverEtapaPorNome(etapas, "Proposta", "vendas", { soNoFunil: true }), { etapa: etapas[2] });
});

Deno.test("nome que não existe em funil nenhum", () => {
  assertEquals(resolverEtapaPorNome(etapas, "Fechamento", "vendas"), { erro: "inexistente" });
});

const funis: Funil[] = [
  { id: "11111111-1111-4111-8111-111111111111", name: "Vendas" },
  { id: "22222222-2222-4222-8222-222222222222", name: "Pós-venda" },
  { id: "33333333-3333-4333-8333-333333333333", name: "pós-venda" },
];

Deno.test("funil pedido: vale o id ou o nome, sem diferenciar caixa nem espaço nas pontas", () => {
  assertEquals(resolverFunil(funis, "11111111-1111-4111-8111-111111111111"), { funil: funis[0] });
  assertEquals(resolverFunil(funis, "  vendas "), { funil: funis[0] });
});

Deno.test("funil pedido que não existe ou com nome repetido não é escolhido por aproximação", () => {
  assertEquals(resolverFunil(funis, "Closer"), { erro: "inexistente" });
  assertEquals(resolverFunil(funis, "44444444-4444-4444-8444-444444444444"), { erro: "inexistente" });
  assertEquals(resolverFunil(funis, "Pós-venda"), { erro: "ambiguo" });
});

Deno.test("funil pedido por id não diferencia caixa", () => {
  assertEquals(resolverFunil(funis, "11111111-1111-4111-8111-111111111111".toUpperCase()), { funil: funis[0] });
});

Deno.test("referência do funil: pipeline e pipeline_id, em texto ou objeto; o id vem antes do nome", () => {
  assertEquals(referenciaDoFunil({ pipeline: " Vendas " }), "Vendas");
  assertEquals(referenciaDoFunil({ pipeline_id: "11111111-1111-4111-8111-111111111111", pipeline: "Outro" }), "11111111-1111-4111-8111-111111111111");
  assertEquals(referenciaDoFunil({ pipeline: { id: "abc", name: "Vendas" } }), "abc");
  assertEquals(referenciaDoFunil({ pipeline: { name: "Vendas" } }), "Vendas");
  assertEquals(referenciaDoFunil({ pipeline: "", pipeline_id: null }), null);
  assertEquals(referenciaDoFunil({ pipeline: ["Vendas"] }), null);
  assertEquals(referenciaDoFunil({ title: "Negócio" }), null);
});

Deno.test("referência do funil: `funil` no topo é da página e não vale; dentro do bloco do negócio vale", () => {
  assertEquals(referenciaDoFunil({ funil: "lancamento-x", funil_id: "abc" }), null);
  assertEquals(referenciaDoFunil({ funil: " Closer " }, { noBlocoDoNegocio: true }), "Closer");
  assertEquals(referenciaDoFunil({ funil_id: "abc", funil: "Closer" }, { noBlocoDoNegocio: true }), "abc");
});

Deno.test("negócio do funil: os das etapas dele e os que ficaram sem etapa", () => {
  assertEquals(filtroDeNegocioNoFunil([etapas[0], etapas[2]]), "stage_id.in.(v0,v1),stage_id.is.null");
});

// ---------------------------------------------------------------------------
// garantirNegocioAberto contra um banco de mentira: só o que a função usa.
// ---------------------------------------------------------------------------

type Linha = Record<string, unknown>;

/** Aceita só o formato de filtroDeNegocioNoFunil: `col.in.(a,b),col.is.null`. */
function casaOr(linha: Linha, expressao: string): boolean {
  const achado = expressao.match(/^(\w+)\.in\.\(([^)]*)\),\1\.is\.null$/);
  if (!achado) throw new Error(`filtro .or fora do esperado: ${expressao}`);
  const valor = linha[achado[1]];
  return valor === null || achado[2].split(",").includes(String(valor));
}

function bancoDeMentira(tabelas: Record<string, Linha[]>): { admin: SupabaseClient; tabelas: Record<string, Linha[]> } {
  const consulta = (tabela: string) => {
    const filtros: ((l: Linha) => boolean)[] = [];
    const ordens: { coluna: string; crescente: boolean }[] = [];
    let limite = Infinity;
    let novo: Linha | null = null;
    const linhas = () => {
      const achadas = (tabelas[tabela] ?? []).filter((l) => filtros.every((f) => f(l)));
      for (const { coluna, crescente } of [...ordens].reverse()) {
        achadas.sort((a, b) => (String(a[coluna]) < String(b[coluna]) ? -1 : 1) * (crescente ? 1 : -1));
      }
      return achadas.slice(0, limite);
    };
    const q = {
      select: () => q,
      eq: (c: string, v: unknown) => (filtros.push((l) => l[c] === v), q),
      or: (expressao: string) => (filtros.push((l) => casaOr(l, expressao)), q),
      order: (c: string, o: { ascending: boolean }) => (ordens.push({ coluna: c, crescente: o.ascending }), q),
      limit: (n: number) => (limite = n, q),
      insert: (linha: Linha) => {
        novo = { id: `novo-${(tabelas[tabela] ??= []).length + 1}`, created_at: "2026-11-13T12:00:00Z", ...linha };
        tabelas[tabela].push(novo);
        return q;
      },
      maybeSingle: () => Promise.resolve({ data: linhas()[0] ?? null, error: null }),
      single: () => Promise.resolve({ data: novo ?? linhas()[0] ?? null, error: null }),
      then: (ok: (r: { data: Linha[]; error: null }) => unknown) => Promise.resolve({ data: linhas(), error: null }).then(ok),
    };
    return q;
  };
  return { admin: { from: consulta } as unknown as SupabaseClient, tabelas };
}

const ORG = "org-1";
const base = (deals: Linha[]) => bancoDeMentira({
  organizations: [{ id: ORG, auto_create_deal_on_conversation: true }],
  pipelines: [
    { id: "sdr", org_id: ORG, is_default: true, created_at: "2026-01-01" },
    { id: "closer", org_id: ORG, is_default: false, created_at: "2026-02-01" },
    { id: "vazio", org_id: ORG, is_default: false, created_at: "2026-03-01" },
  ],
  pipeline_stages: [
    { id: "s0", name: "Lead", order: 0, pipeline_id: "sdr", org_id: ORG },
    { id: "s1", name: "Qualificado", order: 1, pipeline_id: "sdr", org_id: ORG },
    { id: "c0", name: "Reunião", order: 0, pipeline_id: "closer", org_id: ORG },
  ],
  deals,
});
const aberto = (id: string, stage_id: string | null): Linha => ({
  id, org_id: ORG, contact_id: "ana", status: "open", stage_id, created_at: "2026-10-01T10:00:00Z",
});

Deno.test("sem funil pedido: reaproveita o negócio aberto de qualquer funil e abre o novo no padrão", async () => {
  const comAberto = base([aberto("d1", "c0")]);
  assertEquals(await garantirNegocioAberto(comAberto.admin, ORG, "ana", "Ana"), "d1");
  assertEquals(comAberto.tabelas.deals.length, 1);

  const semAberto = base([{ ...aberto("d1", "c0"), status: "won" }]);
  const criado = await garantirNegocioAberto(semAberto.admin, ORG, "ana", "Ana");
  assertEquals(semAberto.tabelas.deals.find((d) => d.id === criado)?.stage_id, "s0");
});

Deno.test("funil pedido: negócio aberto em outro funil não conta, e o novo nasce na primeira etapa do pedido", async () => {
  const b = base([aberto("d1", "s1")]);
  const criado = await garantirNegocioAberto(b.admin, ORG, "ana", "Ana", { pipelineId: "closer" });
  assertEquals(b.tabelas.deals.length, 2);
  assertEquals(b.tabelas.deals.find((d) => d.id === criado)?.stage_id, "c0");
});

Deno.test("funil pedido: reaproveita o aberto do próprio funil e o que ficou sem etapa", async () => {
  const noFunil = base([aberto("d1", "s1"), aberto("d2", "c0")]);
  assertEquals(await garantirNegocioAberto(noFunil.admin, ORG, "ana", "Ana", { pipelineId: "closer" }), "d2");
  assertEquals(noFunil.tabelas.deals.length, 2);

  const orfao = base([aberto("d1", null)]);
  assertEquals(await garantirNegocioAberto(orfao.admin, ORG, "ana", "Ana", { pipelineId: "closer" }), "d1");
  assertEquals(orfao.tabelas.deals.length, 1);
});

Deno.test("funil pedido sem etapas não abre negócio no padrão", async () => {
  const b = base([]);
  assertEquals(await garantirNegocioAberto(b.admin, ORG, "ana", "Ana", { pipelineId: "vazio" }), null);
  assertEquals(b.tabelas.deals.length, 0);
});

// A lista de etapas permitidas da IA é uma só para a organização e pode ter
// etapas de vários funis. A regra "nenhuma marcada = todas" vale por funil.
Deno.test("etapasQueAIAPodeUsar: sem nenhuma marcada, todas do funil", () => {
  const doFunil = etapas.filter((e) => e.pipeline_id === "vendas");
  assertEquals(etapasQueAIAPodeUsar(doFunil, []).map((e) => e.id), doFunil.map((e) => e.id));
});

Deno.test("etapasQueAIAPodeUsar: com marcadas neste funil, só elas", () => {
  const doFunil = etapas.filter((e) => e.pipeline_id === "vendas");
  assertEquals(etapasQueAIAPodeUsar(doFunil, ["v0", "p0"]).map((e) => e.id), ["v0"]);
});

Deno.test("etapasQueAIAPodeUsar: marcadas só em outro funil não travam este", () => {
  const doFunil = etapas.filter((e) => e.pipeline_id === "vendas");
  assertEquals(etapasQueAIAPodeUsar(doFunil, ["p0"]).map((e) => e.id), doFunil.map((e) => e.id));
});
