import { test, expect, type Page } from "@playwright/test";
import { gotoPage, uniqueName } from "./helpers";

async function criarContato(page: Page, nome: string) {
  await page.getByTestId("contact-new").click();
  const dialog = page.getByTestId("contact-dialog");
  await expect(dialog).toBeVisible();
  await dialog.locator("#first_name").fill(nome);
  await dialog.locator("#email").fill(`e2e_${Date.now()}_${Math.floor(Math.random() * 1e6)}@example.com`);
  await page.getByTestId("contact-submit").click();
  await expect(dialog).toBeHidden();
}

/**
 * Seleção múltipla em Contatos: os dois contatos nascem e morrem dentro do
 * teste, e a exclusão em lote é a própria limpeza.
 */
test("contatos: seleciona vários e exclui em lote", async ({ page }) => {
  const base = uniqueName("Lote");
  await gotoPage(page, "/contacts", "Contatos");
  await criarContato(page, `${base} Um`);
  await criarContato(page, `${base} Dois`);

  // A busca pelo prefixo único deixa só os dois na lista.
  await page.getByTestId("contact-search").fill(base);
  const linhas = page.getByTestId("contact-row").filter({ hasText: base });
  await expect(linhas).toHaveCount(2);

  // Sem seleção não há barra de ações.
  await expect(page.getByTestId("contatos-barra-em-massa")).toBeHidden();

  // Marcar um mostra a barra com a contagem; o clique na caixa não abre o contato.
  await linhas.first().getByTestId("contact-select").click();
  await expect(page.getByTestId("contatos-barra-em-massa")).toContainText("1 selecionado");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // "Selecionar todos" marca só o que está na lista filtrada.
  await page.getByTestId("contact-select-all").click();
  await expect(page.getByTestId("contatos-barra-em-massa")).toContainText("2 selecionados");

  // Excluir pede confirmação com a quantidade.
  await page.getByTestId("contatos-excluir-em-massa").click();
  await expect(page.getByRole("heading", { name: "Excluir 2 contatos?" })).toBeVisible();
  await page.getByTestId("confirm-delete-em-massa").click();
  await expect(page.getByText("2 contatos excluídos.")).toBeVisible();
  await expect(linhas).toHaveCount(0);
  await expect(page.getByTestId("contatos-barra-em-massa")).toBeHidden();
});
