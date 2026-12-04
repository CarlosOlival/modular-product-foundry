// deno test supabase/functions/_shared/botaoClicado_test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { botaoClicadoNaMeta, botaoClicadoNoZernio, dadosDoGatilho, GATILHO_CLIQUE_NO_BOTAO } from "./botaoClicado.ts";

Deno.test("botaoClicadoNaMeta: botão de resposta rápida do template", () => {
  assertEquals(
    botaoClicadoNaMeta({ type: "button", button: { text: "Quero saber mais", payload: "QUERO" } }),
    { texto: "Quero saber mais", payload: "QUERO" },
  );
  // A Meta manda o texto do botão como payload quando o template não define um.
  assertEquals(botaoClicadoNaMeta({ type: "button", button: { text: "Sim" } }), { texto: "Sim", payload: null });
});

Deno.test("botaoClicadoNaMeta: botão de mensagem interativa também conta", () => {
  assertEquals(
    botaoClicadoNaMeta({ type: "interactive", interactive: { type: "button_reply", button_reply: { id: "b1", title: "Agendar" } } }),
    { texto: "Agendar", payload: "b1" },
  );
});

Deno.test("botaoClicadoNaMeta: texto digitado, lista e botão sem texto não são clique", () => {
  assertEquals(botaoClicadoNaMeta({ type: "text", text: { body: "Quero saber mais" } }), null);
  assertEquals(botaoClicadoNaMeta({ type: "interactive", interactive: { type: "list_reply", list_reply: { title: "Plano A" } } }), null);
  assertEquals(botaoClicadoNaMeta({ type: "button", button: {} }), null);
});

Deno.test("botaoClicadoNoZernio: botão de template vem em metadata.buttonPayload", () => {
  assertEquals(
    botaoClicadoNoZernio({ message: { text: "Quero saber mais" }, metadata: { buttonPayload: "QUERO" } }),
    { texto: "Quero saber mais", payload: "QUERO" },
  );
});

Deno.test("botaoClicadoNoZernio: botão interativo vem com interactiveType e interactiveId", () => {
  assertEquals(
    botaoClicadoNoZernio({ message: { text: "Agendar", metadata: { interactiveType: "button_reply", interactiveId: "b1" } } }),
    { texto: "Agendar", payload: "b1" },
  );
});

Deno.test("botaoClicadoNoZernio: mensagem comum, lista e clique sem texto não são clique", () => {
  assertEquals(botaoClicadoNoZernio({ message: { text: "Oi" }, metadata: { referral: {} } }), null);
  assertEquals(botaoClicadoNoZernio({ message: { text: "Plano A" }, metadata: { interactiveType: "list_reply", interactiveId: "r1" } }), null);
  assertEquals(botaoClicadoNoZernio({ message: { text: "" }, metadata: { buttonPayload: "QUERO" } }), null);
});

Deno.test("dadosDoGatilho: o que a automação recebe para as condições e as ações", () => {
  assertEquals(GATILHO_CLIQUE_NO_BOTAO, "template_button_clicked");
  assertEquals(
    dadosDoGatilho("conv-1", "whatsapp", { texto: "Quero saber mais", payload: null }),
    { conversation_id: "conv-1", channel: "whatsapp", button_text: "Quero saber mais", button_payload: "" },
  );
});
