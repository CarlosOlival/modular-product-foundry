import { test, expect, type Page } from "@playwright/test";
import { supabaseCtx, type SupabaseCtx } from "./utils/supabase";

/**
 * Com mais de um funil, a ação "Mover negócio de etapa" das Automações oferece
 * as etapas de todos eles, cada funil com o seu nome. Antes só o funil padrão
 * aparecia e não havia como levar o negócio de um funil para outro.
 */
test("Automações: mover negócio lista as etapas de todos os funis, agrupadas", async ({ page }) => {
  const ctx = await supabaseCtx(page);
  const funil = `E2E funil ${Date.now()}`;

  try {
    await page.goto("/settings/automations?secao=funil");
    const linhas = page.getByTestId("pipeline-stage-row");
    await expect(linhas.first()).toBeVisible();
    const etapasDoPadrao = await linhas.count();

    await page.getByTestId("funil-novo").click();
    await page.getByTestId("funil-nome").fill(funil);
    await page.getByTestId("funil-form-salvar").click();
    await expect(page.getByText("Funil criado.")).toBeVisible();

    await page.goto("/automations");
    await page.getByRole("button", { name: "Nova automação" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Adicionar ação" }).click();
    await dialog.getByTestId("action-type").click();
    await page.getByRole("option", { name: "Mover negócio de etapa" }).click();

    await dialog.getByTestId("action-move-deal-stage").click();
    const grupoNovo = page.getByRole("group", { name: funil });
    await expect(grupoNovo).toBeVisible();
    await expect(grupoNovo.getByRole("option")).toHaveCount(etapasDoPadrao);
    // O funil padrão continua na lista, no grupo dele.
    await expect(page.getByRole("group")).toHaveCount(await quantosFunis(page, ctx));
    await expect(page.getByRole("option")).toHaveCount(await quantasEtapas(page, ctx));

    // A etapa escolhida é a do funil novo, não a de mesmo nome do padrão.
    const etapa = grupoNovo.getByRole("option").first();
    const nomeDaEtapa = (await etapa.innerText()).trim();
    await etapa.click();
    await expect(dialog.getByTestId("action-move-deal-stage")).toContainText(nomeDaEtapa);
  } finally {
    await removerFunilDeTeste(page, ctx, funil);
  }
});

const cabecalhos = (ctx: SupabaseCtx) => ({ apikey: ctx.apikey, Authorization: ctx.authorization });

async function contar(page: Page, ctx: SupabaseCtx, tabela: string): Promise<number> {
  const resp = await page.request.get(
    `${ctx.base}/rest/v1/${tabela}?select=id&org_id=eq.${ctx.orgId}`, { headers: cabecalhos(ctx) },
  );
  if (!resp.ok()) throw new Error(`Leitura de ${tabela} falhou: ${resp.status()}`);
  return ((await resp.json()) as unknown[]).length;
}

/** Só entram na lista os funis que têm etapa; o teste cria o dele copiando as do padrão. */
async function quantosFunis(page: Page, ctx: SupabaseCtx): Promise<number> {
  const resp = await page.request.get(
    `${ctx.base}/rest/v1/pipeline_stages?select=pipeline_id&org_id=eq.${ctx.orgId}`, { headers: cabecalhos(ctx) },
  );
  if (!resp.ok()) throw new Error(`Leitura das etapas falhou: ${resp.status()}`);
  const linhas = (await resp.json()) as Array<{ pipeline_id: string }>;
  return new Set(linhas.map((l) => l.pipeline_id)).size;
}

const quantasEtapas = (page: Page, ctx: SupabaseCtx) => contar(page, ctx, "pipeline_stages");

async function removerFunilDeTeste(page: Page, ctx: SupabaseCtx, funil: string): Promise<void> {
  const resp = await page.request.delete(
    `${ctx.base}/rest/v1/pipelines?org_id=eq.${ctx.orgId}&name=eq.${encodeURIComponent(funil)}&is_default=is.false`,
    { headers: cabecalhos(ctx) },
  );
  if (!resp.ok()) throw new Error(`Limpeza do funil de teste falhou: ${resp.status()}`);
}
