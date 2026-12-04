import { test, expect } from "@playwright/test";

/**
 * Sala de reunião (recurso 5, etapas 1 e 2): o que dá para provar sem conta
 * LiveKit. O módulo vem desligado por padrão, então a página da sala avisa em
 * vez de pedir chave; o link de convidado inválido é recusado pela function
 * sem tocar no banco; e o módulo aparece em Configurações > Recursos.
 */
test.describe("Sala de reunião", () => {
  test("convite inválido: a página pública explica e não entra", async ({ page }) => {
    await page.goto("/r/convite-que-nao-existe");
    await expect(page.getByTestId("convite-invalido")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Não deu para abrir este convite")).toBeVisible();
    // Convite com o formato certo (43 caracteres) mas que não existe: a function responde 404.
    await page.goto(`/r/${"A".repeat(43)}`);
    await expect(page.getByTestId("convite-invalido")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Convite não encontrado. Confira o link que você recebeu.")).toBeVisible();
  });

  test("módulo desligado: a sala avisa e Recursos lista o módulo", async ({ page }) => {
    await page.goto("/settings/recursos");
    const linha = page.getByTestId("recurso-sala_reuniao");
    await expect(linha).toBeVisible({ timeout: 20_000 });
    await expect(linha).toContainText("Sala de reunião");
    const interruptor = linha.getByRole("switch");
    if (await interruptor.getAttribute("aria-checked") === "true") {
      test.skip(true, "O módulo está ligado nesta conta; o aviso de módulo desligado não se aplica.");
    }
    await page.goto("/reuniao/00000000-0000-4000-8000-000000000000");
    await expect(page.getByTestId("modulo-desligado")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("heading", { level: 1, name: "Este recurso está desligado" })).toBeVisible();
    await expect(page.getByText("Sala de reunião", { exact: true })).toBeVisible();
  });
});
