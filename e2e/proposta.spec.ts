import { test, expect, type Page } from "@playwright/test";
import { gotoPage, uniqueName } from "./helpers";
import { escolherEmpresaSeObrigatoria } from "./utils/negocio";

/**
 * Proposta simples a partir do negócio (recurso 4): com um produto vinculado,
 * "Gerar proposta" registra a atividade, abre a folha A4 com a tabela e os
 * totais, e os botões de envio aparecem conforme o contato.
 */
async function criarNegocioEAbrir(page: Page, title: string, value = "0") {
  await gotoPage(page, "/deals", "Negócios");
  await page.getByTestId("deal-new").click();
  const dialog = page.getByTestId("deal-dialog");
  await expect(dialog).toBeVisible();
  await dialog.locator("#stage").click();
  await page.getByRole("option").first().click();
  await dialog.locator("#value").fill(value);
  await escolherEmpresaSeObrigatoria(page, dialog);
  await dialog.locator("#title").fill(title);
  await page.getByTestId("deal-submit").click();
  await expect(dialog).toBeHidden();
  await page.locator('[data-testid="deal-card"]', { hasText: title }).click();
  await page.getByTestId("deal-open-full").click();
  await expect(page).toHaveURL(/\/deals\/[0-9a-f-]+$/);
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
}

test("proposta: gera a folha com os itens e registra na linha do tempo", async ({ page }) => {
  const productName = uniqueName("Serviço Proposta");
  const title = uniqueName("Negócio Proposta");

  // Empresa do cliente: obrigatória em B2B e aparece no cabeçalho da proposta.
  const companyName = uniqueName("Cliente Proposta");
  await gotoPage(page, "/companies", "Empresas");
  await page.getByTestId("company-new").click();
  const companyDialog = page.getByTestId("company-dialog");
  await expect(companyDialog).toBeVisible();
  await companyDialog.locator("#name").fill(companyName);
  await page.getByTestId("company-submit").click();
  await expect(companyDialog).toBeHidden();

  await gotoPage(page, "/products", "Produtos");
  await page.getByTestId("product-new").click();
  const productDialog = page.getByTestId("product-dialog");
  await expect(productDialog).toBeVisible();
  await productDialog.locator("#name").fill(productName);
  await productDialog.locator("#price").fill("250");
  await page.getByTestId("product-submit").click();
  await expect(productDialog).toBeHidden();

  await criarNegocioEAbrir(page, title);
  await page.getByTestId("deal-product-select").click();
  await page.getByRole("option", { name: new RegExp(productName) }).click();
  await page.getByTestId("deal-product-qty").fill("2");
  await page.getByTestId("deal-product-add").click();
  await expect(page.getByTestId("deal-value")).toContainText("500");

  const dealUrl = page.url();
  await page.getByTestId("deal-gerar-proposta").click();
  await expect(page).toHaveURL(/\/deals\/[0-9a-f-]+\/proposta$/);

  const folha = page.getByTestId("proposta-folha");
  await expect(folha).toBeVisible();
  await expect(folha.getByText("Proposta comercial")).toBeVisible();
  await expect(folha.getByText(title)).toBeVisible();
  await expect(folha.getByRole("cell", { name: new RegExp(productName) })).toBeVisible();
  await expect(page.getByTestId("proposta-totais")).toContainText("Total da proposta");
  await expect(page.getByTestId("proposta-totais")).toContainText("500");
  // Negócio sem contato: nenhum botão de envio, só o PDF.
  await expect(page.getByTestId("proposta-pdf")).toBeVisible();
  await expect(page.getByTestId("proposta-whatsapp")).toHaveCount(0);
  await expect(page.getByTestId("proposta-email")).toHaveCount(0);

  // A linha do tempo do negócio guarda a atividade.
  await page.goto(dealUrl);
  await expect(page.getByText("Proposta gerada").first()).toBeVisible();
});
