import { test, expect, type Page } from "@playwright/test";
import { escolherEmpresaSeObrigatoria } from "./utils/negocio";

/** Cria um negócio pela tela e devolve o card dele no kanban. */
async function criarNegocio(page: Page, titulo: string) {
  await page.getByTestId("deal-new").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Novo negócio" })).toBeVisible();
  await dialog.locator("#stage").click();
  await page.getByRole("option").first().click();
  await dialog.locator("#value").fill("1000");
  await escolherEmpresaSeObrigatoria(page, dialog);
  await dialog.locator("#title").fill(titulo);
  await dialog.getByRole("button", { name: "Criar negócio" }).click();
  await expect(page.getByText("Negócio criado.")).toBeVisible();
  await expect(dialog).toBeHidden();
  const card = page.locator('[data-testid="deal-card"]', { hasText: titulo });
  await expect(card).toBeVisible();
  return card;
}

test("kanban: ganho, perdido e excluir saem do próprio card, sem abrir o negócio", async ({ page }) => {
  await page.goto("/deals");
  await expect(page.getByRole("heading", { name: "Negócios", level: 1 })).toBeVisible();
  const marca = Date.now();

  // --- Ganho ---
  const ganho = await criarNegocio(page, `Negócio E2E ganho ${marca}`);
  await ganho.getByTestId("deal-acoes").click();
  await page.getByRole("menuitem", { name: "Marcar como ganho" }).click();
  await expect(page.getByText("Negócio marcado como ganho.")).toBeVisible();
  // O card mostra o resultado e o menu passa a oferecer só reabrir.
  await expect(ganho.getByText("Ganho", { exact: true })).toBeVisible();
  await ganho.getByTestId("deal-acoes").click();
  await expect(page.getByRole("menuitem", { name: "Reabrir" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Marcar como ganho" })).toBeHidden();
  await page.keyboard.press("Escape");
  // O menu não abre o resumo do negócio por baixo.
  await expect(page.getByTestId("deal-open-full")).toBeHidden();

  // --- Perdido, com motivo ---
  const perdido = await criarNegocio(page, `Negócio E2E perdido ${marca}`);
  await perdido.getByTestId("deal-acoes").click();
  await page.getByRole("menuitem", { name: "Marcar como perdido" }).click();
  await expect(page.getByRole("heading", { name: "Marcar como perdido" })).toBeVisible();
  await page.getByTestId("deal-confirm-lost").click();
  await expect(page.getByText("Negócio marcado como perdido.")).toBeVisible();
  await expect(perdido.getByText("Perdido", { exact: true })).toBeVisible();
  await expect(page.getByTestId("deal-open-full")).toBeHidden();

  // --- Excluir, com confirmação ---
  const excluido = await criarNegocio(page, `Negócio E2E excluir ${marca}`);
  await excluido.getByTestId("deal-acoes").click();
  await page.getByRole("menuitem", { name: "Excluir" }).click();
  await expect(page.getByRole("heading", { name: "Excluir este negócio?" })).toBeVisible();
  await page.getByTestId("deal-confirm-delete").click();
  await expect(page.getByText("Negócio excluído.")).toBeVisible();
  await expect(excluido).toBeHidden();
});
