import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { avisoDeQueda, decidirEstadoZernio, deveAvisarQueda } from "./saudeCanal.ts";

Deno.test("conta ativa sem pedido de reconexão está ok", () => {
  assertEquals(decidirEstadoZernio({ isActive: true, needsReconnection: false }), { status: "ok", detalhe: null });
});

Deno.test("needsReconnection vence isActive", () => {
  const r = decidirEstadoZernio({ isActive: true, needsReconnection: true });
  assertEquals(r.status, "desconectada");
  assertEquals(r.detalhe, "O Zernio pede para reconectar esta conta.");
});

Deno.test("conta inativa no Zernio fica desconectada", () => {
  const r = decidirEstadoZernio({ isActive: false });
  assertEquals(r.status, "desconectada");
  assertEquals(r.detalhe, "A conta está inativa no Zernio.");
});

Deno.test("campos ausentes não derrubam a conta", () => {
  assertEquals(decidirEstadoZernio({}).status, "ok");
});

Deno.test("avisa só quando a conta acabou de cair", () => {
  assertEquals(deveAvisarQueda("ok", "desconectada"), true);
  assertEquals(deveAvisarQueda(null, "desconectada"), true);
  assertEquals(deveAvisarQueda("desconectada", "desconectada"), false);
  assertEquals(deveAvisarQueda("desconectada", "ok"), false);
  assertEquals(deveAvisarQueda("ok", "ok"), false);
});

Deno.test("aviso diz o canal, o rótulo e onde reconectar", () => {
  const a = avisoDeQueda("whatsapp", "Comercial");
  assertEquals(a.title, "Canal WhatsApp desconectado no Zernio");
  assertEquals(a.body.includes("(Comercial)"), true);
  assertEquals(a.body.includes("Configurações > Integrações > Canais"), true);
  assertEquals(avisoDeQueda("instagram", null).body.includes("("), false);
});
