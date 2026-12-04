// deno test supabase/functions/_shared/convite_test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { type Convite, conviteAberto, conviteDoEmail, normalizarEmail } from "./convite.ts";

const AGORA = new Date("2026-10-26T18:00:00Z");
const daqui = (dias: number) => new Date(AGORA.getTime() + dias * 86_400_000).toISOString();
const base: Convite = {
  id: "c1", email: "vendedor@empresa.com", role: "member", crm_role: "agente",
  expires_at: daqui(7), accepted_at: null, revoked_at: null,
};

Deno.test("normaliza espaços, tabs, quebras de linha e maiúsculas", () => {
  assertEquals(normalizarEmail("  Vendedor@Empresa.COM\t\n"), "vendedor@empresa.com");
});

Deno.test("convite novo está aberto", () => {
  assertEquals(conviteAberto(base, AGORA), true);
});

Deno.test("aceito, cancelado ou vencido não vale", () => {
  assertEquals(conviteAberto({ ...base, accepted_at: AGORA.toISOString() }, AGORA), false);
  assertEquals(conviteAberto({ ...base, revoked_at: AGORA.toISOString() }, AGORA), false);
  assertEquals(conviteAberto({ ...base, expires_at: daqui(-1) }, AGORA), false);
  assertEquals(conviteAberto({ ...base, expires_at: AGORA.toISOString() }, AGORA), false);
});

Deno.test("acha o convite do e-mail sem diferenciar maiúsculas", () => {
  assertEquals(conviteDoEmail([base], "Vendedor@Empresa.com", AGORA)?.id, "c1");
});

Deno.test("e-mail sem convite, ou só com convite vencido: nenhum", () => {
  assertEquals(conviteDoEmail([base], "outro@empresa.com", AGORA), null);
  assertEquals(conviteDoEmail([{ ...base, expires_at: daqui(-1) }], "vendedor@empresa.com", AGORA), null);
});

Deno.test("com um vencido e um novo para o mesmo e-mail, vale o novo", () => {
  const vencido = { ...base, id: "velho", expires_at: daqui(-1) };
  assertEquals(conviteDoEmail([vencido, { ...base, id: "novo" }], "vendedor@empresa.com", AGORA)?.id, "novo");
});
