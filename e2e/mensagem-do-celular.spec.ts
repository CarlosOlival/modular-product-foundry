import { test, expect } from "@playwright/test";

/**
 * Mensagem enviada pelo celular (feedback de 13/11/2026, item 2b): a conversa
 * mostra a mensagem como da empresa, com o aviso de que saiu pelo celular.
 *
 * A mensagem é acrescentada à resposta do banco: nada é gravado. A regra que
 * decide o que entra na conversa está em _shared/mensagemDoCelular_test.ts.
 */

// A consulta das mensagens de uma conversa aberta.
const MENSAGENS_DA_CONVERSA = /\/rest\/v1\/conversation_messages\?select=(\*|%2A)&conversation_id=eq\./;
const TEXTO = "E2E combinado pelo celular, te ligo às 15h";

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test("mensagem com origem celular aparece na conversa com o aviso", async ({ page }) => {
  await page.route(MENSAGENS_DA_CONVERSA, async (route) => {
    const resposta = await route.fetch();
    const mensagens = (await resposta.json()) as Array<Record<string, unknown>>;
    const modelo = mensagens[mensagens.length - 1];
    if (!modelo) return route.fulfill({ response: resposta });
    await route.fulfill({
      response: resposta,
      json: [...mensagens, {
        ...modelo,
        id: "00000000-0000-4000-8000-0000000ce1a1",
        direction: "outbound", content: TEXTO, type: "text", status: "sent", media_url: null,
        is_from_ai: false, is_internal_note: false, sent_by: null, origem: "celular",
        sent_at: new Date().toISOString(),
      }],
    });
  });

  await page.goto("/whatsapp");
  const conversa = page.getByTestId("conversation-item").first();
  // A organização de teste tem as conversas de demonstração; sem elas o teste falha, não pula.
  await expect(conversa).toBeVisible();
  await conversa.click();

  // O painel existe duas vezes na página (computador e celular); só um fica à vista.
  await expect(page.locator("p:visible", { hasText: TEXTO })).toHaveCount(1);
  const aviso = page.locator('[data-testid="mensagem-do-celular"]:visible');
  await expect(aviso).toHaveCount(1);
  await expect(aviso).toHaveText("Enviada pelo celular");
});
