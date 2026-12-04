import { test, expect } from "@playwright/test";
import { removeSeededConversation, supabaseCtx, seedWhatsAppInbox } from "./utils/supabase";

test("inbox WhatsApp: abrir conversa, assumir e devolver para IA", async ({ page }) => {
  // O inbox só existe com provedor configurado; semeamos config + instância +
  // uma conversa (via a sessão autenticada da própria admin — RLS permite).
  const ctx = await supabaseCtx(page);
  const { phone } = await seedWhatsAppInbox(page, ctx);

  try {
  await page.goto("/whatsapp");
  await expect(page.getByRole("heading", { name: "Atendimento", level: 1 })).toBeVisible();

  // Abre a conversa semeada (sem contato vinculado, o nome exibido é o telefone).
  await page.getByRole("button", { name: new RegExp(phone) }).click();

  // Estado inicial: a conversa está com a IA. O selo diz "IA ativa" se a IA da
  // empresa responde e "Aguardando atendente" se está desligada (a regra tem
  // teste próprio em src/lib/iaDaConversa.test.ts); a base do e2e pode estar nos dois estados.
  // O selo é o da conversa semeada, na lista: outra conversa da base não serve de prova.
  const seloDaIA = page.getByRole("button", { name: new RegExp(phone) }).getByTestId(/^status-conversa-(ai_active|sem-ia)$/);
  await expect(seloDaIA).toBeVisible();

  // Assumir atendimento (IA → humano).
  await page.getByRole("button", { name: "Assumir" }).click();
  await expect(page.getByText("Você assumiu a conversa.")).toBeVisible();
  await expect(page.getByText("Em atendimento humano").first()).toBeVisible();

  // Devolver para IA (humano → IA).
  await page.getByRole("button", { name: "Devolver para IA" }).click();
  await expect(page.getByText("Conversa devolvida para a IA.")).toBeVisible();
  await expect(seloDaIA).toBeVisible();
  } finally {
    await removeSeededConversation(page, ctx, phone);
  }
});
