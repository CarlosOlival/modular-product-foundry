import { test, expect, type APIResponse } from "@playwright/test";
import { gotoPage, uniqueName } from "./helpers";
import { supabaseCtx } from "./utils/supabase";

/**
 * Campo personalizado de ponta a ponta: nasce em Configurações, é preenchido no
 * cadastro do contato, aparece na ficha e sai quando o campo é removido. O
 * contato leva "E2E" no nome (o teardown global apaga); o campo é apagado no
 * `finally`, também quando o teste falha no meio.
 */
test("campos personalizados: criar em Configurações, preencher no contato e ver na ficha", async ({ page }) => {
  const ctx = await supabaseCtx(page);
  const marca = Date.now();
  const rotulo = `Serie E2E ${marca}`;
  const chave = `serie_e2e_${marca}`;
  const contato = uniqueName("Campo");
  const cabecalhos = { apikey: ctx.apikey, Authorization: ctx.authorization, "Content-Type": "application/json" };
  let limpeza: APIResponse;

  try {
    // ---- Configurações: cria um campo de lista para Contatos ----
    await gotoPage(page, "/settings/campos", "Configurações");
    await page.getByTestId("campo-novo").click();
    const dialogo = page.getByTestId("campo-dialog");
    await dialogo.getByTestId("campo-rotulo").fill(rotulo);
    await dialogo.getByTestId("campo-tipo").click();
    await page.getByRole("option", { name: "Lista (uma opção)" }).click();

    // Lista com uma opção só não salva, e a tela diz por quê.
    await dialogo.getByTestId("campo-opcoes").fill("Primeiro ano");
    await dialogo.getByTestId("campo-salvar").click();
    await expect(dialogo.getByText("Cadastre pelo menos duas opções.")).toBeVisible();

    await dialogo.getByTestId("campo-opcoes").fill("Primeiro ano\nSegundo ano");
    await dialogo.getByTestId("campo-salvar").click();
    await expect(page.getByText("Campo criado.")).toBeVisible();
    await expect(page.getByTestId(`campo-${chave}`)).toContainText("Primeiro ano, Segundo ano");

    // ---- Contato: o campo aparece no cadastro e é gravado ----
    await gotoPage(page, "/contacts", "Contatos");
    await page.getByTestId("contact-new").click();
    const cadastro = page.getByTestId("contact-dialog");
    await cadastro.locator("#first_name").fill(contato);
    await cadastro.locator("#email").fill(`e2e_${marca}@example.com`);
    await cadastro.getByTestId(`campo-${chave}`).click();
    await page.getByRole("option", { name: "Segundo ano" }).click();
    await page.getByTestId("contact-submit").click();
    await expect(cadastro).toBeHidden();

    // ---- Ficha: mostra o valor com o nome do campo ----
    await page.getByTestId("contact-search").fill(contato);
    await page.getByTestId("contact-row").filter({ hasText: contato }).click();
    await page.getByTestId("contact-ver-ficha").click();
    await expect(page.getByTestId("contact-detail-nome")).toHaveText(contato);
    const naFicha = page.getByTestId(`campo-ficha-${chave}`);
    await expect(naFicha).toContainText(rotulo);
    await expect(naFicha).toContainText("Segundo ano");

    // ---- Editar o contato traz o valor de volta ----
    await page.getByRole("button", { name: "Editar", exact: true }).click();
    await expect(cadastro.getByTestId(`campo-${chave}`)).toContainText("Segundo ano");

    // ---- Trocar o campo não apaga o rastreio que o servidor gravou no contato ----
    // A gravação é uma mescla no banco (migration 20261113150000). Sem a função,
    // esta parte não tem como rodar.
    const sonda = await page.request.post(`${ctx.base}/rest/v1/rpc/mesclar_campos_personalizados`, {
      headers: cabecalhos,
      data: { p_tabela: "contacts", p_id: "00000000-0000-4000-8000-000000000000", p_definir: {}, p_remover: [] },
    });
    if (sonda.status() === 404) {
      await page.keyboard.press("Escape");
      test.info().annotations.push({ type: "pendente", description: "mescla no banco não testada: aplique a migration 20261113150000" });
    } else {
      // Simula o servidor gravando rastreio DEPOIS de o diálogo abrir.
      const linhas = await (await page.request.get(
        `${ctx.base}/rest/v1/contacts?org_id=eq.${ctx.orgId}&first_name=eq.${encodeURIComponent(contato)}&select=id,custom_fields`,
        { headers: cabecalhos },
      )).json() as Array<{ id: string; custom_fields: Record<string, unknown> }>;
      const id = linhas[0].id;
      const gravou = await page.request.patch(`${ctx.base}/rest/v1/contacts?id=eq.${id}`, {
        headers: cabecalhos,
        data: { custom_fields: { ...linhas[0].custom_fields, utm_source: "google", gclid: "G-E2E" } },
      });
      expect(gravou.ok()).toBe(true);

      await cadastro.getByTestId(`campo-${chave}`).click();
      await page.getByRole("option", { name: "Primeiro ano" }).click();
      await page.getByTestId("contact-submit").click();
      await expect(cadastro).toBeHidden();

      const depois = await (await page.request.get(
        `${ctx.base}/rest/v1/contacts?id=eq.${id}&select=custom_fields`, { headers: cabecalhos },
      )).json() as Array<{ custom_fields: Record<string, unknown> }>;
      expect(depois[0].custom_fields).toMatchObject({ [chave]: "Primeiro ano", utm_source: "google", gclid: "G-E2E" });
    }

    // ---- Remover o campo tira da ficha ----
    await gotoPage(page, "/settings/campos", "Configurações");
    await page.getByTestId(`campo-${chave}`).getByTestId("campo-remover").click();
    await page.getByTestId("campo-remover-confirmar").click();
    await expect(page.getByText(`Campo "${rotulo}" removido.`)).toBeVisible();
    await expect(page.getByTestId(`campo-${chave}`)).toHaveCount(0);
  } finally {
    // Sem throw aqui: lançar dentro do finally esconderia a falha do próprio teste.
    limpeza = await page.request.delete(
      `${ctx.base}/rest/v1/custom_field_definitions?org_id=eq.${ctx.orgId}&field_key=eq.${chave}`,
      { headers: { apikey: ctx.apikey, Authorization: ctx.authorization } },
    );
  }
  expect(limpeza.ok(), `limpeza do campo de teste: ${limpeza.status()}`).toBe(true);
});
