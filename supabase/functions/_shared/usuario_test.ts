// deno test supabase/functions/_shared/usuario_test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { decidirAcesso, usuarioAprovado } from "./usuario.ts";

const ORG = "org-1";
const aprovado = { org_id: ORG, is_approved: true, is_active: true };

Deno.test("sem login: 401", () => {
  assertEquals(decidirAcesso(null, null, false), { ok: false, status: 401, erro: "Não autorizado" });
});

Deno.test("conta pendente de aprovação: 403", () => {
  const r = decidirAcesso("u1", { ...aprovado, is_approved: false }, false);
  assertEquals(r.ok, false);
  assertEquals(r.ok === false && r.status, 403);
});

Deno.test("conta desativada: 403, mesmo admin", () => {
  assertEquals(decidirAcesso("u1", { ...aprovado, is_active: false }, true).ok, false);
});

Deno.test("sem organização: 403", () => {
  assertEquals(decidirAcesso("u1", { ...aprovado, org_id: null }, false).ok, false);
});

Deno.test("aprovado e ativo passa, com a org dele", () => {
  assertEquals(decidirAcesso("u1", aprovado, false), { ok: true, userId: "u1", orgId: ORG, ehAdmin: false });
});

Deno.test("exigir admin: membro aprovado é barrado, admin passa", () => {
  assertEquals(decidirAcesso("u1", aprovado, false, true).ok, false);
  assertEquals(decidirAcesso("u1", aprovado, true, true).ok, true);
});

function clientFalso(perfil: unknown, admin: boolean) {
  const consulta = (linha: unknown) => {
    const q = { select: () => q, eq: () => q, maybeSingle: () => Promise.resolve({ data: linha }) };
    return q;
  };
  return {
    auth: { getUser: (t: string) => Promise.resolve({ data: { user: t === "token-bom" ? { id: "u1" } : null } }) },
    from: (tabela: string) => consulta(tabela === "profiles" ? perfil : admin ? { role: "admin" } : null),
  };
}

Deno.test("usuarioAprovado lê token, perfil e papel", async () => {
  const req = (t?: string) => new Request("http://x", { headers: t ? { Authorization: `Bearer ${t}` } : {} });
  assertEquals((await usuarioAprovado(req(), clientFalso(aprovado, false))).ok, false);
  assertEquals((await usuarioAprovado(req("token-ruim"), clientFalso(aprovado, false))).ok, false);
  assertEquals((await usuarioAprovado(req("token-bom"), clientFalso({ ...aprovado, is_approved: false }, false))).ok, false);
  assertEquals((await usuarioAprovado(req("token-bom"), clientFalso(aprovado, false))).ok, true);
  assertEquals((await usuarioAprovado(req("token-bom"), clientFalso(aprovado, false), { exigirAdmin: true })).ok, false);
  assertEquals((await usuarioAprovado(req("token-bom"), clientFalso(aprovado, true), { exigirAdmin: true })).ok, true);
});
