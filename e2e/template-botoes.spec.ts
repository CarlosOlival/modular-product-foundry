import { test, expect } from "@playwright/test";
import { supabaseCtx } from "./utils/supabase";
import { simularProvedorOficial } from "./utils/provedorOficial";

/**
 * Templates com botões (feedback de 13/11/2026, T1 a T4): a tela monta o
 * template com respostas rápidas, link e telefone, mostra a prévia e manda os
 * botões para a function. Nada vai para a Meta: a function é interceptada.
 */

const LISTADOS = [
  {
    id: "1", name: "boas_vindas", status: "APPROVED", category: "MARKETING", language: "pt_BR",
    body_text: "Oi {{1}}!", param_count: 1,
    buttons: [{ type: "QUICK_REPLY", text: "Quero saber mais" }, { type: "URL", text: "Ver site", url: "https://exemplo.com" }],
  },
  { id: "2", name: "sem_botao", status: "APPROVED", category: "UTILITY", language: "pt_BR", body_text: "Aviso", param_count: 0, buttons: [] },
];

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test("cria template com botões: prévia ao vivo, validação e envio dos botões para a function", async ({ page }) => {
  const ctx = await supabaseCtx(page);
  await simularProvedorOficial(page, ctx);
  const criados: Array<Record<string, unknown>> = [];
  await page.route("**/functions/v1/message-templates", async (route) => {
    const pedido = route.request().postDataJSON() as Record<string, unknown>;
    if (pedido.action !== "create") {
      return route.fulfill({ status: 200, json: { provider: "meta_official", templates: LISTADOS } });
    }
    criados.push(pedido);
    await route.fulfill({
      status: 200,
      json: {
        ok: true, provider: "meta_official", template: { name: pedido.name, status: "PENDING" },
        buttons_count: (pedido.buttons as unknown[]).length,
      },
    });
  });

  await page.goto("/settings/campaigns?tab=templates");

  // A lista mostra os botões de cada template.
  const botoesNaLista = page.getByTestId("tpl-lista-botoes");
  await expect(botoesNaLista.first()).toHaveText("Quero saber mais · Ver site");
  await expect(botoesNaLista.nth(1)).toHaveText("Nenhum");

  await page.getByRole("button", { name: "Novo template" }).click();
  const dialogo = page.getByTestId("tpl-dialog");
  await expect(dialogo).toBeVisible();

  await page.locator("#tpl-name").fill("e2e_com_botoes");
  await page.locator("#tpl-body").fill("Olá *{{1}}*, podemos conversar?");
  await page.getByLabel("Exemplo da variável 1").fill("Marina");
  await page.locator("#tpl-footer").fill("Equipe E2E");

  // Prévia: exemplo no lugar da variável, em negrito, e o rodapé.
  const previa = page.getByTestId("tpl-previa");
  await expect(previa).toContainText("Olá Marina, podemos conversar?");
  await expect(previa.locator("span.font-semibold")).toHaveText("Marina");
  await expect(previa).toContainText("Equipe E2E");

  // Link primeiro, resposta rápida depois: a prévia mostra na ordem do WhatsApp.
  await page.getByTestId("tpl-botao-novo-URL").click();
  await page.getByTestId("tpl-botao-texto").nth(0).fill("Ver site");
  await page.getByTestId("tpl-botao-link").fill("exemplo.com");
  await page.getByTestId("tpl-botao-novo-QUICK_REPLY").click();
  await page.getByTestId("tpl-botao-texto").nth(1).fill("Quero sim");
  await expect(page.getByTestId("tpl-previa-botao")).toHaveText(["Quero sim", "Ver site"]);

  // Link sem https:// não passa, e nada é enviado.
  await page.getByRole("button", { name: "Criar template" }).click();
  await expect(page.getByText("O link do botão precisa começar com https://.")).toBeVisible();
  expect(criados).toHaveLength(0);

  await page.getByTestId("tpl-botao-link").fill("https://exemplo.com");
  await page.getByRole("button", { name: "Criar template" }).click();
  await expect(page.getByText(/enviado para revisão da Meta/)).toBeVisible();
  await expect(dialogo).toBeHidden();

  expect(criados).toHaveLength(1);
  expect(criados[0]).toMatchObject({
    action: "create",
    name: "e2e_com_botoes",
    body_text: "Olá *{{1}}*, podemos conversar?",
    footer_text: "Equipe E2E",
    example_params: ["Marina"],
    buttons: [
      { type: "URL", text: "Ver site", url: "https://exemplo.com" },
      { type: "QUICK_REPLY", text: "Quero sim" },
    ],
  });
});

test("limites dos botões: 2 links e 1 telefone", async ({ page }) => {
  const ctx = await supabaseCtx(page);
  await simularProvedorOficial(page, ctx);
  await page.route("**/functions/v1/message-templates", (route) =>
    route.fulfill({ status: 200, json: { provider: "meta_official", templates: LISTADOS } }));

  await page.goto("/settings/campaigns?tab=templates");
  await page.getByRole("button", { name: "Novo template" }).click();

  const novoLink = page.getByTestId("tpl-botao-novo-URL");
  await novoLink.click();
  await novoLink.click();
  await expect(novoLink).toBeDisabled();

  const novoTelefone = page.getByTestId("tpl-botao-novo-PHONE_NUMBER");
  await novoTelefone.click();
  await expect(novoTelefone).toBeDisabled();
  await expect(page.getByTestId("tpl-botao-novo-QUICK_REPLY")).toBeEnabled();
  await expect(page.getByTestId("tpl-botao")).toHaveCount(3);
});

test("function publicada antes dos botões: a tela avisa que o template saiu sem eles", async ({ page }) => {
  const ctx = await supabaseCtx(page);
  await simularProvedorOficial(page, ctx);
  await page.route("**/functions/v1/message-templates", async (route) => {
    const pedido = route.request().postDataJSON() as Record<string, unknown>;
    // A function antiga não conhece botões: lista sem o campo e cria sem devolver a contagem.
    if (pedido.action !== "create") {
      const semBotoes = LISTADOS.map(({ buttons: _buttons, ...resto }) => resto);
      return route.fulfill({ status: 200, json: { provider: "meta_official", templates: semBotoes } });
    }
    await route.fulfill({ status: 200, json: { ok: true, provider: "meta_official", template: { name: pedido.name, status: "PENDING" } } });
  });

  await page.goto("/settings/campaigns?tab=templates");
  await expect(page.getByTestId("tpl-lista-botoes").first()).toHaveText("Não informado");

  await page.getByRole("button", { name: "Novo template" }).click();
  await page.locator("#tpl-name").fill("e2e_function_antiga");
  await page.locator("#tpl-body").fill("Podemos conversar?");
  await page.getByTestId("tpl-botao-novo-QUICK_REPLY").click();
  await page.getByTestId("tpl-botao-texto").fill("Quero sim");
  await page.getByRole("button", { name: "Criar template" }).click();

  await expect(page.getByText(/criado SEM os botões/)).toBeVisible();
  await expect(page.getByText(/enviado para revisão da Meta/)).toHaveCount(0);
});

test("template de autenticação não oferece botões", async ({ page }) => {
  const ctx = await supabaseCtx(page);
  await simularProvedorOficial(page, ctx);
  await page.route("**/functions/v1/message-templates", (route) =>
    route.fulfill({ status: 200, json: { provider: "meta_official", templates: LISTADOS } }));

  await page.goto("/settings/campaigns?tab=templates");
  await page.getByRole("button", { name: "Novo template" }).click();
  await page.getByTestId("tpl-botao-novo-QUICK_REPLY").click();
  await page.getByTestId("tpl-botao-texto").fill("Quero sim");
  await expect(page.getByTestId("tpl-previa-botao")).toHaveCount(1);

  await page.locator("#tpl-category").click();
  await page.getByRole("option", { name: "Autenticação" }).click();
  await expect(page.getByTestId("tpl-botoes")).toHaveCount(0);
  await expect(page.getByTestId("tpl-previa-botao")).toHaveCount(0);
});
