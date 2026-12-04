// deno test supabase/functions/_shared/templateWhatsapp_test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  componenteDeBotoes, contarParametros, corpoMeta, corpoZernio, lerBotoes, normalizarTemplate, renderTemplate,
  temBotaoQueOCrmNaoEnvia, validarBotoes, validarParametros,
} from "./templateWhatsapp.ts";

const aprovado = { name: "retomada", language: "pt_BR", status: "APPROVED", category: "UTILITY", body_text: "Olá {{1}}, pedido {{2}}.", param_count: 2, id: "1", buttons: [] };

Deno.test("normaliza o template da Meta e do Zernio (type maiúsculo ou minúsculo)", () => {
  const meta = normalizarTemplate({ id: "9", name: "a", status: "approved", category: "utility", language: "pt_BR", components: [{ type: "BODY", text: "Oi {{1}}" }] });
  assertEquals(meta.status, "APPROVED");
  assertEquals(meta.body_text, "Oi {{1}}");
  assertEquals(meta.param_count, 1);
  const zernio = normalizarTemplate({ name: "b", components: [{ type: "body", text: "Sem variável" }] });
  assertEquals(zernio.param_count, 0);
  assertEquals(zernio.id, null);
});

Deno.test("conta variáveis distintas", () => {
  assertEquals(contarParametros("{{1}} {{2}} {{ 1 }}"), 2);
});

Deno.test("monta o texto que fica gravado na conversa", () => {
  assertEquals(renderTemplate(aprovado.body_text, ["Marina", "A-7"]), "Olá Marina, pedido A-7.");
});

Deno.test("recusa template não aprovado, quantidade errada e valor vazio", () => {
  assertEquals(validarParametros({ ...aprovado, status: "PENDING" }, ["a", "b"]), "Este template ainda não foi aprovado pelo WhatsApp.");
  assertEquals(validarParametros(aprovado, ["a"]), "O template espera 2 variável(is) e foram enviadas 1.");
  assertEquals(validarParametros(aprovado, ["a", "  "]), "Preencha todas as variáveis do template.");
  assertEquals(validarParametros(aprovado, ["a", "b"]), null);
});

Deno.test("recusa valor que quebra a regra da Meta (linha nova ou longo demais)", () => {
  assertEquals(validarParametros(aprovado, ["a", "b\nc"]), "As variáveis não podem ter quebra de linha.");
  assertEquals(validarParametros(aprovado, ["a", "x".repeat(1025)]), "Variável longa demais para o WhatsApp.");
});

Deno.test("corpo do envio pela Meta leva as variáveis como parâmetros de texto", () => {
  assertEquals(corpoMeta("5511999990000", { nome: "retomada", idioma: "pt_BR" }, ["Marina"]), {
    messaging_product: "whatsapp",
    to: "5511999990000",
    type: "template",
    template: {
      name: "retomada",
      language: { code: "pt_BR" },
      components: [{ type: "body", parameters: [{ type: "text", text: "Marina" }] }],
    },
  });
  // Template sem variável não leva components (a Meta recusa components vazio).
  assertEquals("components" in corpoMeta("55", { nome: "x", idioma: "pt_BR" }, []).template, false);
});

Deno.test("corpo do envio pelo Zernio", () => {
  assertEquals(corpoZernio("acc1", "5511999990000", { nome: "retomada", idioma: "pt_BR" }, ["Marina"]), {
    accountId: "acc1", participantId: "5511999990000", templateName: "retomada", templateLanguage: "pt_BR", templateParams: ["Marina"],
  });
  assertEquals("templateParams" in corpoZernio("acc1", "55", { nome: "x", idioma: "pt_BR" }, []), false);
});

// ---- Botões do template (feedback de 13/11/2026, T1 e T3) ----

Deno.test("lista os botões do template, com o type em qualquer caixa", () => {
  const meta = normalizarTemplate({
    name: "a",
    components: [
      { type: "BODY", text: "Oi" },
      { type: "BUTTONS", buttons: [{ type: "QUICK_REPLY", text: "Quero saber mais" }, { type: "URL", text: "Ver site", url: "https://exemplo.com" }] },
    ],
  });
  assertEquals(meta.buttons, [
    { type: "QUICK_REPLY", text: "Quero saber mais" },
    { type: "URL", text: "Ver site", url: "https://exemplo.com" },
  ]);
  const zernio = normalizarTemplate({
    name: "b",
    components: [{ type: "body", text: "Oi" }, { type: "buttons", buttons: [{ type: "phone_number", text: "Ligar", phone_number: "+5511999990000" }] }],
  });
  assertEquals(zernio.buttons, [{ type: "PHONE_NUMBER", text: "Ligar", phone_number: "+5511999990000" }]);
  assertEquals(normalizarTemplate({ name: "c", components: [{ type: "BODY", text: "Oi" }] }).buttons, []);
});

Deno.test("lê os botões do pedido e recusa formato errado em vez de descartar", () => {
  assertEquals(
    lerBotoes([{ type: "quick_reply", text: " Sim " }, { type: "URL", text: "Site", url: " https://x.com " }]),
    { botoes: [{ type: "QUICK_REPLY", text: "Sim" }, { type: "URL", text: "Site", url: "https://x.com" }] },
  );
  assertEquals(lerBotoes(undefined), { botoes: [] });
  const erro = { erro: "Os botões do template vieram num formato inválido." };
  assertEquals(lerBotoes("QUICK_REPLY"), erro);
  assertEquals(lerBotoes({ type: "QUICK_REPLY", text: "Sim" }), erro);
  assertEquals(lerBotoes([{ type: "QUICK_REPLY", text: "Sim" }, "lixo"]), erro);
  assertEquals(lerBotoes([{ type: "QUICK_REPLY", text: {} }]), erro);
});

Deno.test("template com botão de valor variável aparece na lista e não é enviado", () => {
  const cupom = normalizarTemplate({
    name: "cupom", status: "APPROVED",
    components: [{ type: "BODY", text: "Oi" }, { type: "BUTTONS", buttons: [{ type: "COPY_CODE", text: "Copiar código" }] }],
  });
  assertEquals(cupom.buttons.map((b) => b.text), ["Copiar código"]);
  assertEquals(temBotaoQueOCrmNaoEnvia(cupom.buttons), true);
  assertEquals(
    validarParametros(cupom, []),
    "Este template tem botão com valor variável (link, cupom ou código), que o CRM ainda não envia.",
  );
  assertEquals(temBotaoQueOCrmNaoEnvia([{ type: "URL", text: "Pedido", url: "https://x.com/{{1}}" }]), true);
  assertEquals(temBotaoQueOCrmNaoEnvia([{ type: "QUICK_REPLY", text: "Sim" }, { type: "URL", text: "Site", url: "https://x.com" }]), false);
});

Deno.test("valida os botões: tipo, texto, quantidade, link e telefone", () => {
  const resposta = (text: string) => ({ type: "QUICK_REPLY" as const, text });
  assertEquals(validarBotoes([]), null);
  assertEquals(validarBotoes([resposta("Sim"), resposta("Não")]), null);
  assertEquals(validarBotoes([{ type: "OUTRO" as "URL", text: "x" }]), "Tipo de botão inválido.");
  assertEquals(validarBotoes([resposta("")]), "Todo botão precisa de um texto.");
  assertEquals(validarBotoes([resposta("x".repeat(26))]), "O texto do botão pode ter até 25 caracteres.");
  assertEquals(validarBotoes([resposta("Sim"), resposta("sim ")]), "Dois botões não podem ter o mesmo texto.");
  assertEquals(validarBotoes(Array.from({ length: 11 }, (_, i) => resposta(`Opção ${i}`))), "O template pode ter até 10 botões.");
  assertEquals(validarBotoes([{ type: "URL", text: "Site", url: "exemplo.com" }]), "O link do botão precisa começar com https://.");
  assertEquals(validarBotoes([{ type: "URL", text: "Site", url: "https://x.com/{{1}}" }]), "O link do botão não pode ter variável.");
  assertEquals(validarBotoes([{ type: "URL", text: "Site", url: "https://x.com/" + "a".repeat(2000) }]), "O link do botão pode ter até 2000 caracteres.");
  assertEquals(
    validarBotoes([1, 2, 3].map((n) => ({ type: "URL" as const, text: `Site ${n}`, url: "https://x.com" }))),
    "O template pode ter até 2 botões de link.",
  );
  assertEquals(validarBotoes([{ type: "PHONE_NUMBER", text: "Ligar", phone_number: "11 99999-0000" }]), "O telefone do botão precisa estar no formato +5511999990000.");
  assertEquals(
    validarBotoes([1, 2].map((n) => ({ type: "PHONE_NUMBER" as const, text: `Ligar ${n}`, phone_number: "+5511999990000" }))),
    "O template pode ter só 1 botão de telefone.",
  );
});

Deno.test("monta o componente de botões na caixa de cada provedor, respostas rápidas primeiro", () => {
  const botoes = [
    { type: "URL" as const, text: "Site", url: "https://x.com" },
    { type: "QUICK_REPLY" as const, text: "Sim" },
    { type: "PHONE_NUMBER" as const, text: "Ligar", phone_number: "+5511999990000" },
  ];
  assertEquals(componenteDeBotoes(botoes, "upper"), {
    type: "BUTTONS",
    buttons: [
      { type: "QUICK_REPLY", text: "Sim" },
      { type: "URL", text: "Site", url: "https://x.com" },
      { type: "PHONE_NUMBER", text: "Ligar", phone_number: "+5511999990000" },
    ],
  });
  assertEquals(componenteDeBotoes([botoes[1]], "lower"), { type: "buttons", buttons: [{ type: "quick_reply", text: "Sim" }] });
  assertEquals(componenteDeBotoes([], "upper"), null);
});
