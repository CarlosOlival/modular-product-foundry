import { test, expect } from "@playwright/test";
import { supabaseCtx } from "./utils/supabase";

/**
 * Gatilho "Cliente clicou em botão da mensagem": a automação é criada com a
 * condição pelo texto do botão e fica gravada no formato que o servidor lê
 * (tipo `template_button_clicked`, campo `button_text`).
 */
test("Automações: gatilho de clique no botão com condição pelo texto do botão", async ({ page }) => {
  const ctx = await supabaseCtx(page);
  const nome = `Automação E2E botão ${Date.now()}`;

  await page.goto("/automations");
  await page.getByRole("button", { name: "Nova automação" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("#auto-name").fill(nome);

  await dialog.getByTestId("automation-trigger").click();
  await page.getByRole("option", { name: "Cliente clicou em botão da mensagem" }).click();
  await expect(dialog.getByTestId("automation-trigger-hint")).toContainText("Texto do botão");

  await dialog.getByRole("button", { name: "Adicionar condição" }).click();
  await dialog.getByLabel("Campo da condição").click();
  await page.getByRole("option", { name: "Texto do botão" }).click();
  await dialog.getByPlaceholder("valor").fill("Quero saber mais");

  await dialog.getByRole("button", { name: "Adicionar ação" }).click();
  await dialog.getByRole("button", { name: "Criar automação" }).click();
  await expect(page.getByText("Automação criada.")).toBeVisible();

  const resp = await page.request.get(
    `${ctx.base}/rest/v1/automations?select=trigger,conditions&org_id=eq.${ctx.orgId}&name=eq.${encodeURIComponent(nome)}`,
    { headers: { apikey: ctx.apikey, Authorization: ctx.authorization } },
  );
  expect(resp.ok()).toBe(true);
  const [gravada] = await resp.json();
  expect(gravada.trigger.type).toBe("template_button_clicked");
  expect(gravada.conditions).toEqual([{ field: "button_text", op: "eq", value: "Quero saber mais" }]);
});
