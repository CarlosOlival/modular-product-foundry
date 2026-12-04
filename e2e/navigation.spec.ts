import { test, expect } from "@playwright/test";

// Navegação pelo sidebar: abre o grupo, clica cada item e confirma a rota (e o
// título quando conhecido). Só Analytics começa aberto; os outros grupos
// começam recolhidos e abrem no clique do título.
const ITEMS = [
  { grupo: "CRM", link: "Contatos", url: /\/contacts$/, heading: "Contatos" },
  { grupo: "CRM", link: "Empresas", url: /\/companies$/, heading: "Empresas" },
  { grupo: "CRM", link: "Negócios", url: /\/deals$/, heading: "Negócios" },
  { grupo: "Atendimento", link: "WhatsApp", url: /\/whatsapp$/, heading: null },
  { grupo: "Conta", link: "Configurações", url: /\/settings/, heading: "Configurações" },
] as const;

test.describe("navegação pelo sidebar", () => {
  // Espera a barra lateral, não o título do Dashboard: sem dado a home troca
  // para os primeiros passos e o título "Dashboard" nem sempre aparece.
  test.beforeEach(async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page.getByRole("navigation").getByRole("button", { name: "Analytics", exact: true })).toBeVisible();
  });

  test("só Analytics começa aberto", async ({ page }) => {
    const nav = page.getByRole("navigation");
    await expect(nav.getByRole("button", { name: "Analytics", exact: true })).toHaveAttribute("aria-expanded", "true");
    await expect(nav.getByRole("link", { name: "Dashboard", exact: true })).toBeVisible();
  });

  for (const item of ITEMS) {
    test(`vai para ${item.link}`, async ({ page }) => {
      const nav = page.getByRole("navigation");
      const grupo = nav.getByRole("button", { name: item.grupo, exact: true });
      await expect(grupo).toHaveAttribute("aria-expanded", "false");
      await expect(nav.getByRole("link", { name: item.link, exact: true })).toHaveCount(0);
      await grupo.click();
      await nav.getByRole("link", { name: item.link, exact: true }).click();
      await expect(page).toHaveURL(item.url);
      if (item.heading) {
        await expect(page.getByRole("heading", { name: item.heading, level: 1 })).toBeVisible();
      }
    });
  }
});
