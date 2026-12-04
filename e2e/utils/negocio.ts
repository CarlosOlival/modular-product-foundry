import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Em organização B2B o diálogo do negócio exige empresa ("Empresa (obrigatória)").
 * Os testes não devem depender do modelo de negócio gravado no banco: se o
 * campo estiver lá, escolhe a primeira empresa existente. Sem empresa cadastrada
 * o teste para com uma mensagem clara em vez de um "diálogo não fechou".
 */
export async function escolherEmpresaSeObrigatoria(page: Page, dialog: Locator): Promise<void> {
  const empresa = dialog.getByRole("combobox", { name: /Empresa \(obrigatória\)/ });
  if ((await empresa.count()) === 0) return;
  await empresa.click();
  const opcoes = page.getByRole("option").filter({ hasNotText: "Sem empresa" });
  await expect(opcoes.first(), "organização B2B sem nenhuma empresa cadastrada: crie uma antes do negócio").toBeVisible();
  await opcoes.first().click();
}
