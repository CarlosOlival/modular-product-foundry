import { describe, expect, it } from "vitest";
import { herdeirosDaCarteira, podeSerRemovido } from "@/lib/equipe";

const pessoa = (id: string, extra: Partial<{ is_active: boolean; is_approved: boolean; role: "admin" | "member" | null }> = {}) => ({
  id, full_name: id, is_active: true, is_approved: true, role: "member" as "admin" | "member" | null, ...extra,
});

const equipe = [
  pessoa("ana", { role: "admin" }),
  pessoa("bia"),
  pessoa("caio", { is_active: false }),
  pessoa("duda", { is_active: false, is_approved: false }),
  pessoa("edu", { is_approved: false }),
  pessoa("fabi", { is_active: false, role: "admin" }),
];

describe("podeSerRemovido", () => {
  it("só quem está inativo ou recusado, nunca a própria pessoa nem um administrador", () => {
    const removiveis = equipe.filter((m) => podeSerRemovido(m, "ana")).map((m) => m.id);
    expect(removiveis).toEqual(["caio", "duda"]);
  });

  it("a própria conta não aparece como removível mesmo inativa", () => {
    expect(podeSerRemovido(pessoa("caio", { is_active: false }), "caio")).toBe(false);
  });
});

describe("herdeirosDaCarteira", () => {
  it("lista só usuários ativos e aprovados, sem quem está sendo removido", () => {
    expect(herdeirosDaCarteira(equipe, "caio").map((m) => m.id)).toEqual(["ana", "bia"]);
  });

  it("sem ninguém ativo, a lista vem vazia", () => {
    expect(herdeirosDaCarteira([pessoa("caio", { is_active: false })], "caio")).toEqual([]);
  });
});
