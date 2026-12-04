// deno test supabase/functions/_shared/apiLista_test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { comEtapaEFunil, fatiarPagina, filtroDeBuscaPorTexto, idsDistintos, lerDesde, lerIdDeAnuncio, lerLimite, lerOffset, LIMITE_LISTA, padraoLikeExato } from "./apiLista.ts";

Deno.test("limite: padrão 50, teto 200, lixo vira o padrão", () => {
  assertEquals(lerLimite(null), 50);
  assertEquals(lerLimite("200"), 200);
  assertEquals(lerLimite("5000"), LIMITE_LISTA);
  assertEquals(lerLimite("0"), 50);
  assertEquals(lerLimite("-3"), 1);
  assertEquals(lerLimite("abc"), 50);
});

Deno.test("offset: ausente é 0; texto, negativo e fração são erro", () => {
  assertEquals(lerOffset(null), { ok: true, valor: 0 });
  assertEquals(lerOffset(""), { ok: true, valor: 0 });
  assertEquals(lerOffset("400"), { ok: true, valor: 400 });
  assertEquals(lerOffset("-1").ok, false);
  assertEquals(lerOffset("1.5").ok, false);
  assertEquals(lerOffset("dez").ok, false);
});

Deno.test("desde: ISO vira UTC; número solto e texto são erro; ausente é null", () => {
  assertEquals(lerDesde("updated_since", "2026-10-01T00:00:00-03:00"), { ok: true, valor: "2026-10-01T03:00:00.000Z" });
  assertEquals(lerDesde("updated_since", "2026-10-01"), { ok: true, valor: "2026-10-01T00:00:00.000Z" });
  assertEquals(lerDesde("updated_since", null), { ok: true, valor: null });
  assertEquals(lerDesde("updated_since", "1").ok, false);
  assertEquals(lerDesde("created_since", "ontem").ok, false);
  assertEquals(lerDesde("created_since", "2026-13-45").ok, false);
});

Deno.test("página: a linha extra diz que há mais; sem ela, next_offset null", () => {
  assertEquals(fatiarPagina([1, 2, 3], 2, 0), { itens: [1, 2], next_offset: 2 });
  assertEquals(fatiarPagina([3, 4], 2, 2), { itens: [3, 4], next_offset: null });
  assertEquals(fatiarPagina([], 200, 400), { itens: [], next_offset: null });
});

Deno.test("ad_id: só caracteres de id, para não virar filtro arbitrário", () => {
  assertEquals(lerIdDeAnuncio("120210000123"), { ok: true, valor: "120210000123" });
  assertEquals(lerIdDeAnuncio(null), { ok: true, valor: null });
  assertEquals(lerIdDeAnuncio("1,custom_fields->>x.eq.1").ok, false);
  assertEquals(lerIdDeAnuncio("a b").ok, false);
});

Deno.test("negócio ganha stage e pipeline das buscas em lote; sem etapa, null", () => {
  const etapas = [
    { id: "s1", name: "Novo", pipeline_id: "p1", win_probability: 10 },
    { id: "s2", name: "Órfã", pipeline_id: "p-sumiu", win_probability: null },
  ];
  const funis = [{ id: "p1", name: "Vendas" }];
  const r = comEtapaEFunil([
    { id: "d1", stage_id: "s1" }, { id: "d2", stage_id: null }, { id: "d3", stage_id: "s2" }, { id: "d4", stage_id: "s-sumiu" },
  ], etapas, funis);
  assertEquals(r[0], { id: "d1", stage_id: "s1", stage: { id: "s1", name: "Novo", win_probability: 10 }, pipeline: { id: "p1", name: "Vendas" } });
  assertEquals([r[1].stage, r[1].pipeline], [null, null]);
  assertEquals([r[2].stage?.name, r[2].pipeline], ["Órfã", null]);
  assertEquals([r[3].stage, r[3].pipeline], [null, null]);
});

Deno.test("ids distintos sem nulos", () => {
  assertEquals(idsDistintos(["a", null, "b", "a", undefined, ""]), ["a", "b"]);
});

Deno.test("busca por texto: termo vai citado e com curingas escapados, sem abrir o filtro OR", () => {
  // Termo comum: três colunas, padrão %termo% entre aspas.
  assertEquals(
    filtroDeBuscaPorTexto("ana"),
    `first_name.ilike."%ana%",last_name.ilike."%ana%",email.ilike."%ana%"`,
  );
  // Vírgula e parêntese não viram uma condição extra do OR: ficam dentro das aspas.
  assertEquals(
    filtroDeBuscaPorTexto("x),or(id.not.is.null"),
    `first_name.ilike."%x),or(id.not.is.null%",last_name.ilike."%x),or(id.not.is.null%",email.ilike."%x),or(id.not.is.null%"`,
  );
  // Aspas e barra invertida são escapadas para o PostgREST; % e _ para o LIKE.
  // Termo a"b\c%d_e  ->  LIKE a"b\\c\%d\_e  ->  citado "%a\"b\\\\c\\%d\\_e%".
  const citado = String.raw`"%a\"b\\\\c\\%d\\_e%"`;
  assertEquals(
    filtroDeBuscaPorTexto(String.raw`a"b\c%d_e`),
    `first_name.ilike.${citado},last_name.ilike.${citado},email.ilike.${citado}`,
  );
});

Deno.test("e-mail exato: _ e % do parâmetro não viram curinga", () => {
  assertEquals(padraoLikeExato("ana_b@x.com"), String.raw`ana\_b@x.com`);
  assertEquals(padraoLikeExato("%"), String.raw`\%`);
});
