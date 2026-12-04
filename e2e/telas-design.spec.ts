import { test, expect } from "@playwright/test";

/**
 * Ajustes de tela do feedback de 13/11/2026: Kanban com altura própria e cor por
 * coluna, Integrações agrupadas por assunto e contraste no tema escuro.
 */

test("Kanban cabe na janela: a barra horizontal não vai para o fim da página", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/deals");
  const quadro = page.getByTestId("kanban-quadro");
  await expect(quadro).toBeVisible();

  const caixa = await quadro.boundingBox();
  expect(caixa).not.toBeNull();
  expect(caixa!.y + caixa!.height).toBeLessThanOrEqual(900);
  // A página em si não rola por causa do quadro.
  const alturaDaPagina = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(alturaDaPagina).toBeLessThanOrEqual(900);
});

test("Kanban: cada coluna tem a faixa com a cor da etapa", async ({ page }) => {
  await page.goto("/deals");
  const colunas = page.getByTestId("kanban-column");
  await expect(colunas.first()).toBeVisible();
  const total = await colunas.count();
  await expect(page.getByTestId("kanban-faixa")).toHaveCount(total);
  const cor = await page.getByTestId("kanban-faixa").first().evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(cor).not.toBe("rgba(0, 0, 0, 0)");
});

test("Integrações: cards agrupados por assunto, canais no primeiro grupo", async ({ page }) => {
  await page.goto("/settings/integrations");
  const secoes = page.getByTestId("integracoes-secao");
  await expect(secoes.first()).toHaveText(/canais de atendimento/i);
  await expect(secoes).toHaveText([
    /canais de atendimento/i, /ia, voz e reunião/i, /e-mail e agenda/i, /vendas e outros sistemas/i, /migração e histórico/i,
  ]);
  await expect(page.getByTestId("integration-channels")).toBeVisible();
});

test("tema escuro: aba ativa e selo padrão têm contraste", async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("tema", "dark"));
  await page.goto("/settings/integrations");
  const ativa = page.getByTestId("settings-tab").and(page.locator('[data-state="active"]'));
  await expect(ativa).toBeVisible();
  // O fundo da aba ativa é mais claro que a página: antes era mais escuro e sumia.
  const fundo = await ativa.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(fundo).toMatch(/rgba\(255, 255, 255, 0\.\d+\)/);

  // O selo "essencial" usava navy fixo sobre fundo escuro.
  const selo = page.getByTestId("integration-channels").locator(".ds-pill--default").first();
  await expect(selo).toBeVisible();
  const corDoTexto = await selo.evaluate((el) => getComputedStyle(el).color);
  expect(corDoTexto).not.toBe("rgb(10, 31, 59)");
});
