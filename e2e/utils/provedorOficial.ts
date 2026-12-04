import type { Page } from "@playwright/test";
import type { SupabaseCtx } from "./supabase";

/**
 * Faz a tela enxergar a organização como conectada pela API Oficial (Meta).
 *
 * A organização de teste usa Evolution, então o provedor oficial é simulado na
 * borda: a leitura de `messaging_config` e `meta_configs` e a RPC das contas de
 * canal (é por ela que a tela sabe que há provedor oficial). A function
 * `message-templates` fica por conta de cada teste, que decide o que ela devolve.
 */
export async function simularProvedorOficial(page: Page, ctx: SupabaseCtx): Promise<void> {
  await page.route("**/rest/v1/messaging_config*", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const resp = await route.fetch();
    const corpo = await resp.json();
    const linha = Array.isArray(corpo) ? corpo[0] : corpo;
    const ajustada = { ...linha, org_id: ctx.orgId, provider: "meta_official" };
    await route.fulfill({ response: resp, status: 200, json: Array.isArray(corpo) ? [ajustada] : ajustada });
  });
  await page.route("**/rest/v1/meta_configs*", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    await route.fulfill({
      status: 200,
      json: { id: "00000000-0000-0000-0000-0000000000e2", org_id: ctx.orgId, is_active: true, phone_number_id: "e2e", business_account_id: "e2e" },
    });
  });
  await page.route("**/rest/v1/rpc/contas_de_canal*", (route) =>
    route.fulfill({
      status: 200,
      json: [{
        id: "00000000-0000-0000-0000-0000000000e3", provider: "meta_official", channel: "whatsapp", label: "Meta e2e",
        role: "ambos", ai_enabled: true, ai_instruction: "", ai_funnel_mode: "inherit", notifications_default: false,
        is_active: true, created_at: new Date().toISOString(), evolution_config_id: null,
        meta_config_id: "00000000-0000-0000-0000-0000000000e2", zernio_account_id: null, estado: "conectada", detalhe: "e2e",
      }],
    }));
}
