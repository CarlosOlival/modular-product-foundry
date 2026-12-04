import { test, expect, type Route } from "@playwright/test";

/**
 * Remover membro inativo (feedback de 13/11/2026, item 21).
 *
 * A tela é exercitada com um usuário inativo acrescentado à resposta do banco e
 * com a chamada de remoção interceptada: nenhuma conta é criada nem apagada.
 * A função do banco (remover_membro_inativo) é provada à parte, em transação
 * desfeita, como administrador e como membro comum.
 */

const INATIVO = {
  id: "00000000-0000-4000-8000-00000000e2e1",
  full_name: "E2E Inativo Remover",
  email: "e2e-inativo@exemplo.invalid",
  is_active: false,
  is_approved: true,
};

// A consulta da tela de Usuários: todos os perfis, do mais novo para o mais antigo.
const LISTA_DE_PERFIS = /\/rest\/v1\/profiles\?select=(\*|%2A)&order=created_at\.desc/;

async function acrescentarInativo(route: Route) {
  const resposta = await route.fetch();
  const perfis = (await resposta.json()) as Array<Record<string, unknown>>;
  // Copia o formato de um perfil real para não faltar coluna que a tela lê.
  const modelo = perfis[0] ?? {};
  await route.fulfill({ response: resposta, json: [{ ...modelo, ...INATIVO, manager_id: null, avatar_url: null }, ...perfis] });
}

// A tela pode refazer a consulta de perfis quando o teste já acabou: as rotas saem sem erro.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test("usuário inativo ganha Remover; a remoção pede o herdeiro e chama o banco com os dois ids", async ({ page }) => {
  await page.route(LISTA_DE_PERFIS, acrescentarInativo);
  const chamadas: Array<Record<string, string>> = [];
  await page.route("**/rest/v1/rpc/remover_membro_inativo", async (route) => {
    chamadas.push(route.request().postDataJSON());
    await route.fulfill({ json: { contatos: 2, empresas: 0, negocios: 1, compromissos: 0, conversas: 0 } });
  });

  await page.goto("/settings/team");
  const botao = page.getByTestId(`team-remover-${INATIVO.id}`);
  await expect(botao).toBeVisible();
  // Usuário ativo não tem o botão.
  await expect(page.locator('[data-testid^="team-remover-"]')).toHaveCount(1);

  await botao.click();
  const dialogo = page.getByTestId("remover-membro-dialog");
  await expect(dialogo).toContainText("Remover E2E Inativo Remover?");
  await expect(dialogo).toContainText("não dá para desfazer");

  // Sem herdeiro escolhido, não remove.
  const confirmar = page.getByTestId("remover-membro-confirmar");
  await expect(confirmar).toBeDisabled();

  await page.getByTestId("remover-membro-herdeiro").click();
  const opcoes = page.getByRole("option");
  await expect(opcoes.first()).toBeVisible();
  // Quem sai não aparece como herdeiro.
  await expect(page.getByRole("option", { name: INATIVO.full_name })).toHaveCount(0);
  await opcoes.first().click();

  await confirmar.click();
  await expect(page.getByText("Usuário removido. A carteira foi passada adiante.")).toBeVisible();
  await expect(dialogo).toBeHidden();

  expect(chamadas).toHaveLength(1);
  expect(chamadas[0].p_membro).toBe(INATIVO.id);
  expect(chamadas[0].p_herdeiro).toMatch(/^[0-9a-f-]{36}$/);
  expect(chamadas[0].p_herdeiro).not.toBe(INATIVO.id);
});

test("recusa do banco aparece na tela em português e o diálogo continua aberto", async ({ page }) => {
  await page.route(LISTA_DE_PERFIS, acrescentarInativo);
  await page.route("**/rest/v1/rpc/remover_membro_inativo", (route) =>
    route.fulfill({
      status: 400,
      json: { code: "P0001", message: "Quem fica com a carteira precisa ser um usuário ativo", details: null, hint: null },
    }));

  await page.goto("/settings/team");
  await page.getByTestId(`team-remover-${INATIVO.id}`).click();
  await page.getByTestId("remover-membro-herdeiro").click();
  await page.getByRole("option").first().click();
  await page.getByTestId("remover-membro-confirmar").click();

  await expect(page.getByText("Quem fica com a carteira precisa ser um usuário ativo")).toBeVisible();
  await expect(page.getByTestId("remover-membro-dialog")).toBeVisible();
});
