// deno test supabase/functions/_shared/mensagemDoCelular_test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  conteudoDaMensagemEnviada, conteudoEnviado, destinoDoEco, ecoDaMeta, type EnviadaRecente, enviadaNoZernio,
  telefoneDaConversa,
} from "./mensagemDoCelular.ts";

const enviada = (extra: Partial<EnviadaRecente>): EnviadaRecente => ({
  id: "m1", content: "Oi, tudo bem?", type: "text", provider_message_id: null, ...extra,
});

Deno.test("destinoDoEco: mensagem que o CRM já gravou com o id do provedor é ignorada", () => {
  const recentes = [enviada({ provider_message_id: "ABC" })];
  assertEquals(destinoDoEco({ idNoProvedor: "ABC", texto: "Oi, tudo bem?", tipo: "text" }, recentes), { acao: "ignorar" });
});

Deno.test("destinoDoEco: envio do CRM sem id recebe o id, em vez de duplicar", () => {
  const recentes = [enviada({ id: "m7", content: "  Segue a proposta. " })];
  assertEquals(
    destinoDoEco({ idNoProvedor: "XYZ", texto: "Segue a proposta.", tipo: "text" }, recentes),
    { acao: "completar", mensagemId: "m7" },
  );
});

Deno.test("destinoDoEco: mídia enviada pelo CRM sem id casa pelo tipo", () => {
  const recentes = [enviada({ id: "m9", content: null, type: "audio" })];
  assertEquals(
    destinoDoEco({ idNoProvedor: "AUD", texto: "", tipo: "audio" }, recentes),
    { acao: "completar", mensagemId: "m9" },
  );
});

Deno.test("destinoDoEco: texto diferente do que o CRM enviou veio do celular", () => {
  const recentes = [enviada({ content: "Bom dia" }), enviada({ id: "m2", provider_message_id: "OUTRO" })];
  assertEquals(destinoDoEco({ idNoProvedor: "NOVO", texto: "Te ligo às 15h", tipo: "text" }, recentes), { acao: "gravar" });
});

Deno.test("destinoDoEco: mensagem igual, mas que já tem outro id, não é a mesma", () => {
  const recentes = [enviada({ provider_message_id: "ANTIGA" })];
  assertEquals(destinoDoEco({ idNoProvedor: "NOVA", texto: "Oi, tudo bem?", tipo: "text" }, recentes), { acao: "gravar" });
});

Deno.test("destinoDoEco: sem id do provedor não há como evitar duplicata, então não grava", () => {
  assertEquals(destinoDoEco({ idNoProvedor: null, texto: "Oi", tipo: "text" }, []), { acao: "ignorar" });
});

Deno.test("telefoneDaConversa: só conversa individual tem telefone", () => {
  assertEquals(telefoneDaConversa("5511999990000@s.whatsapp.net"), "5511999990000");
  assertEquals(telefoneDaConversa("98765432109876@lid"), "98765432109876");
  assertEquals(telefoneDaConversa("120363000000000000@g.us"), null);
  assertEquals(telefoneDaConversa("status@broadcast"), null);
  assertEquals(telefoneDaConversa("12345@newsletter"), null);
  assertEquals(telefoneDaConversa(""), null);
});

Deno.test("conteudoDaMensagemEnviada: texto, legenda e tipo de mídia", () => {
  assertEquals(conteudoDaMensagemEnviada({ conversation: "Oi" }), { tipo: "text", texto: "Oi", previa: "Oi" });
  assertEquals(
    conteudoDaMensagemEnviada({ extendedTextMessage: { text: "Link: x" } }),
    { tipo: "text", texto: "Link: x", previa: "Link: x" },
  );
  assertEquals(
    conteudoDaMensagemEnviada({ imageMessage: { caption: "Planta" } }),
    { tipo: "image", texto: "Planta", previa: "Planta" },
  );
  assertEquals(conteudoDaMensagemEnviada({ audioMessage: {} }), { tipo: "audio", texto: "", previa: "🎤 Áudio" });
  assertEquals(conteudoDaMensagemEnviada({ documentMessage: {} }), { tipo: "document", texto: "", previa: "📎 Documento" });
  assertEquals(conteudoDaMensagemEnviada({ videoMessage: {} }), { tipo: "video", texto: "", previa: "🎥 Vídeo" });
});

Deno.test("conteudoDaMensagemEnviada: mensagem temporária e de visualização única são lidas por dentro", () => {
  assertEquals(
    conteudoDaMensagemEnviada({ ephemeralMessage: { message: { conversation: "Some em 24h" } } }),
    { tipo: "text", texto: "Some em 24h", previa: "Some em 24h" },
  );
  assertEquals(
    conteudoDaMensagemEnviada({ viewOnceMessageV2: { message: { imageMessage: {} } } }),
    { tipo: "image", texto: "", previa: "📷 Foto" },
  );
});

Deno.test("conteudoDaMensagemEnviada: reação, enquete e protocolo não viram mensagem", () => {
  assertEquals(conteudoDaMensagemEnviada({ reactionMessage: { text: "👍" } }), null);
  assertEquals(conteudoDaMensagemEnviada({ protocolMessage: {} }), null);
  assertEquals(conteudoDaMensagemEnviada({}), null);
});

// ---- Zernio e Meta (número com Coexistence) ----

Deno.test("destinoDoEco: o provedor que manda dois ids casa por qualquer um deles", () => {
  const recentes = [enviada({ provider_message_id: "interno-1" })];
  assertEquals(
    destinoDoEco({ idNoProvedor: "wamid.1", outrosIds: ["interno-1"], texto: "Oi, tudo bem?", tipo: "text" }, recentes),
    { acao: "ignorar" },
  );
});

Deno.test("conteudoEnviado: texto vira prévia; mídia sem legenda mostra o rótulo; vazio não é mensagem", () => {
  assertEquals(conteudoEnviado("text", "Te ligo às 15h"), { tipo: "text", texto: "Te ligo às 15h", previa: "Te ligo às 15h" });
  assertEquals(conteudoEnviado("image", ""), { tipo: "image", texto: "", previa: "📷 Foto" });
  assertEquals(conteudoEnviado("audio", ""), { tipo: "audio", texto: "", previa: "🎤 Áudio" });
  assertEquals(conteudoEnviado("document", "Contrato"), { tipo: "document", texto: "Contrato", previa: "Contrato" });
  assertEquals(conteudoEnviado("text", "  "), null);
});

const AGORA = Date.parse("2026-11-15T12:00:00Z");
const eventoZernio = (message: Record<string, unknown>, conversation: Record<string, unknown> = {}) => ({
  event: "message.sent",
  message: {
    id: "interno-9", conversationId: "conv-1", platform: "whatsapp", platformMessageId: "wamid.9",
    direction: "outgoing", text: "Já te respondo", attachments: [], sentAt: "2026-11-15T11:59:30Z", sentVia: null,
    ...message,
  },
  conversation: { id: "conv-1", participantId: "+5511999990000", ...conversation },
});

Deno.test("enviadaNoZernio: mensagem do aplicativo do WhatsApp entra como enviada pelo celular", () => {
  assertEquals(enviadaNoZernio(eventoZernio({}), AGORA), {
    ids: ["wamid.9", "interno-9"], texto: "Já te respondo", plataforma: "whatsapp", origem: "celular",
    enviadaEm: "2026-11-15T11:59:30.000Z", conversaNoZernio: "conv-1", participante: "5511999990000",
  });
});

Deno.test("enviadaNoZernio: o que saiu do painel ou de automação do Zernio entra sem o rótulo de celular", () => {
  const lida = enviadaNoZernio(eventoZernio({ sentVia: "human" }), AGORA);
  assertEquals(typeof lida === "string" ? lida : lida.origem, null);
  const instagram = enviadaNoZernio(eventoZernio({ platform: "instagram" }), AGORA);
  assertEquals(typeof instagram === "string" ? instagram : instagram.origem, null);
});

Deno.test("enviadaNoZernio: recebida, sem id ou antiga demais não entra, e o motivo é dito", () => {
  assertEquals(enviadaNoZernio(eventoZernio({ direction: "incoming" }), AGORA), "não é mensagem enviada");
  assertEquals(enviadaNoZernio(eventoZernio({ sentVia: "api" }), AGORA), "enviada pela API (o CRM já registra)");
  assertEquals(enviadaNoZernio(eventoZernio({ sentVia: "bulk-api" }), AGORA), "enviada pela API (o CRM já registra)");
  assertEquals(enviadaNoZernio(eventoZernio({ id: undefined, platformMessageId: undefined }), AGORA), "enviada sem id do provedor");
  assertEquals(
    enviadaNoZernio(eventoZernio({ sentAt: "2026-11-13T11:00:00Z" }), AGORA),
    "enviada antes da conexão (histórico antigo)",
  );
});

Deno.test("enviadaNoZernio: data inválida não derruba; vale a hora da chegada", () => {
  const lida = enviadaNoZernio(eventoZernio({ sentAt: "ontem" }), AGORA);
  assertEquals(typeof lida === "string" ? lida : lida.enviadaEm, null);
});

Deno.test("ecoDaMeta: texto e áudio enviados pelo aplicativo; outros tipos ficam de fora", () => {
  assertEquals(
    ecoDaMeta({ id: "wamid.A", to: "5511999990000", timestamp: "1794743970", type: "text", text: { body: "Oi" } }, AGORA),
    { id: "wamid.A", telefone: "5511999990000", tipo: "text", texto: "Oi", midiaId: null, enviadaEm: "2026-11-15T11:59:30.000Z" },
  );
  const audio = ecoDaMeta({ id: "wamid.B", to: "5511999990000", type: "audio", audio: { id: "midia-1" } }, AGORA);
  assertEquals(typeof audio === "string" ? audio : [audio.tipo, audio.midiaId, audio.enviadaEm], ["audio", "midia-1", null]);
  assertEquals(ecoDaMeta({ id: "wamid.C", to: "5511999990000", type: "reaction" }, AGORA), "enviada sem texto nem áudio");
  assertEquals(ecoDaMeta({ to: "5511999990000", type: "text", text: { body: "Oi" } }, AGORA), "enviada sem id do provedor");
  assertEquals(ecoDaMeta({ id: "wamid.D", type: "text", text: { body: "Oi" } }, AGORA), "enviada sem destinatário");
});
