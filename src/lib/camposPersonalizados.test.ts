import { describe, expect, it } from "vitest";
import {
  alteracoesDosCampos, chaveDoRotulo, ehChaveDoSistema, motivoDaDefinicao, motivoDosCampos, numeroDigitado, opcoesDoCampo,
  temAlteracao, valorDoCampoParaExibir, valoresIniciais, type DefinicaoDoCampo,
} from "./camposPersonalizados";

const campo = (mais: Partial<DefinicaoDoCampo>): DefinicaoDoCampo => ({
  id: mais.field_key ?? "id", entity_type: "contact", field_key: "campo", field_label: "Campo", field_type: "text",
  options: [], is_required: false, field_order: 0, ...mais,
});

const SERIE = campo({ field_key: "serie", field_label: "Série", field_type: "select", options: ["1º ano", "2º ano"] });
const ALUNOS = campo({ field_key: "alunos", field_label: "Alunos", field_type: "number" });
const BOLSISTA = campo({ field_key: "bolsista", field_label: "Bolsista", field_type: "boolean" });
const INTERESSES = campo({ field_key: "interesses", field_label: "Interesses", field_type: "multi_select", options: ["Integral", "Bilíngue"] });
const VISITA = campo({ field_key: "visita", field_label: "Data da visita", field_type: "date" });
const ESCOLA = campo({ field_key: "escola", field_label: "Escola", is_required: true });

describe("chaveDoRotulo", () => {
  it("vira chave sem acento, em minúsculas e com sublinhado", () => {
    expect(chaveDoRotulo("Série do Aluno")).toBe("serie_do_aluno");
    expect(chaveDoRotulo("  Nº de filhos (até 12)  ")).toBe("n_de_filhos_ate_12");
    expect(chaveDoRotulo("!!!")).toBe("");
  });

  it("corta em 40 caracteres sem deixar sublinhado na ponta", () => {
    const chave = chaveDoRotulo("a".repeat(39) + " bcd");
    expect(chave).toBe("a".repeat(39));
  });
});

describe("motivoDaDefinicao", () => {
  const existentes = [SERIE];

  it("aceita campo novo válido", () => {
    expect(motivoDaDefinicao({ rotulo: "Turno", tipo: "text", opcoes: [] }, existentes)).toBeNull();
  });

  it("recusa rótulo vazio, repetido e chave que o sistema já usa para rastreio e canal", () => {
    expect(motivoDaDefinicao({ rotulo: "  ", tipo: "text", opcoes: [] }, existentes)).toBe("Dê um nome ao campo.");
    expect(motivoDaDefinicao({ rotulo: "Série", tipo: "text", opcoes: [] }, existentes)).toBe("Já existe um campo com esse nome.");
    expect(motivoDaDefinicao({ rotulo: "UTM Source", tipo: "text", opcoes: [] }, existentes))
      .toBe('O nome "UTM Source" é usado pelo sistema. Escolha outro.');
    expect(motivoDaDefinicao({ rotulo: "Instagram", tipo: "text", opcoes: [] }, existentes))
      .toBe('O nome "Instagram" é usado pelo sistema. Escolha outro.');
  });

  it("lista de opções precisa de pelo menos duas, sem repetir", () => {
    expect(motivoDaDefinicao({ rotulo: "Turno", tipo: "select", opcoes: ["Manhã"] }, existentes)).toBe("Cadastre pelo menos duas opções.");
    expect(motivoDaDefinicao({ rotulo: "Turno", tipo: "select", opcoes: ["Manhã", " manhã "] }, existentes)).toBe("Há opções repetidas.");
    expect(motivoDaDefinicao({ rotulo: "Turno", tipo: "multi_select", opcoes: ["Manhã", "Tarde"] }, existentes)).toBeNull();
  });

  it("editar um campo não esbarra no próprio nome nem na chave, que não muda", () => {
    expect(motivoDaDefinicao({ rotulo: "Série", tipo: "select", opcoes: ["1º", "2º"] }, existentes, SERIE)).toBeNull();
    expect(motivoDaDefinicao({ rotulo: "Origem", tipo: "select", opcoes: ["1º", "2º"] }, existentes, SERIE)).toBeNull();
    expect(motivoDaDefinicao({ rotulo: "Alunos", tipo: "select", opcoes: ["1º", "2º"] }, [SERIE, ALUNOS], SERIE))
      .toBe("Já existe um campo com esse nome.");
  });

  it("campo renomeado continua dono da chave: o nome antigo aponta quem a ocupa", () => {
    const renomeado = { ...SERIE, field_label: "Prazo" };
    expect(motivoDaDefinicao({ rotulo: "Série", tipo: "text", opcoes: [] }, [renomeado]))
      .toBe('Já existe um campo com esse nome (hoje chamado "Prazo").');
  });
});

describe("opcoesDoCampo", () => {
  it("lê só texto, sem vazio", () => {
    expect(opcoesDoCampo(["A", " ", 3, null, "B"])).toEqual(["A", "B"]);
    expect(opcoesDoCampo("A,B")).toEqual([]);
  });
});

describe("valoresIniciais", () => {
  it("traz o que está gravado, no formato de cada tipo, e ignora o que não é campo", () => {
    const gravado = { serie: "2º ano", alunos: 30, bolsista: true, interesses: ["Integral"], visita: "2026-11-20", utm_source: "google" };
    expect(valoresIniciais([SERIE, ALUNOS, BOLSISTA, INTERESSES, VISITA], gravado)).toEqual({
      serie: "2º ano", alunos: "30", bolsista: true, interesses: ["Integral"], visita: "2026-11-20",
    });
  });

  it("valor gravado com tipo errado vira vazio, em vez de quebrar o formulário", () => {
    expect(valoresIniciais([ALUNOS, BOLSISTA, INTERESSES], { alunos: { a: 1 }, bolsista: "sim", interesses: "Integral" }))
      .toEqual({ alunos: "", bolsista: false, interesses: [] });
    expect(valoresIniciais([SERIE], null)).toEqual({ serie: "" });
  });
});

describe("numeroDigitado", () => {
  it("entende vírgula decimal e ponto de milhar", () => {
    expect(numeroDigitado("1.234,56")).toBe(1234.56);
    expect(numeroDigitado("12,5")).toBe(12.5);
    expect(numeroDigitado("1.200")).toBe(1200);
    expect(numeroDigitado("1234.56")).toBe(1234.56);
    expect(numeroDigitado(" -30 ")).toBe(-30);
  });

  it("o que não é número não vira número por aproximação", () => {
    for (const texto of ["doze", "1e3", "0x10", "1,2,3", "", "12 alunos"]) expect(numeroDigitado(texto)).toBeNull();
  });
});

describe("alteracoesDosCampos", () => {
  const defs = [SERIE, ALUNOS, BOLSISTA, INTERESSES, VISITA];

  it("só entra o que a pessoa mudou, no tipo de cada campo", () => {
    const gravado = { utm_source: "google", serie: "1º ano", alunos: 30 };
    const valores = { ...valoresIniciais(defs, gravado), serie: "2º ano", bolsista: true, interesses: ["Integral"] };
    expect(alteracoesDosCampos(defs, gravado, valores)).toEqual({
      definir: { serie: "2º ano", bolsista: true, interesses: ["Integral"] },
      remover: [],
    });
  });

  it("formulário salvo sem mexer em nada não altera nada", () => {
    const gravado = { serie: "9º ano", alunos: "muitos", visita: "13/11/2026", interesses: ["Robótica"], gclid: "G1" };
    const semMexer = alteracoesDosCampos(defs, gravado, valoresIniciais(defs, gravado));
    expect(semMexer).toEqual({ definir: {}, remover: [] });
    expect(temAlteracao(semMexer)).toBe(false);
  });

  it("sim/não que ninguém marcou não vira Não; marcado e desmarcado, vira", () => {
    expect(alteracoesDosCampos([BOLSISTA], {}, { bolsista: false })).toEqual({ definir: {}, remover: [] });
    expect(alteracoesDosCampos([BOLSISTA], { bolsista: true }, { bolsista: false })).toEqual({ definir: { bolsista: false }, remover: [] });
  });

  it("campo esvaziado sai do registro; número digitado à brasileira é gravado como número", () => {
    expect(alteracoesDosCampos([SERIE, ALUNOS], { serie: "1º ano", alunos: 30 }, { serie: "", alunos: "1.200" }))
      .toEqual({ definir: { alunos: 1200 }, remover: ["serie"] });
  });

  it("campo fora do formulário (definição que chegou depois de abrir) não é tocado", () => {
    expect(alteracoesDosCampos([SERIE, ALUNOS], { alunos: 30 }, { serie: "2º ano" })).toEqual({ definir: { serie: "2º ano" }, remover: [] });
  });
});

describe("motivoDosCampos", () => {
  it("número que não é número bloqueia com o nome do campo, em vez de descartar o valor", () => {
    expect(motivoDosCampos([ALUNOS], { alunos: "doze" })).toBe('"Alunos" precisa ser um número.');
    expect(motivoDosCampos([ALUNOS], { alunos: "1.200,5" })).toBeNull();
  });

  it("lista o nome dos obrigatórios sem valor; sim/não nunca falta", () => {
    const obrigatorios = [ESCOLA, { ...INTERESSES, is_required: true }, { ...BOLSISTA, is_required: true }];
    expect(motivoDosCampos(obrigatorios, { escola: " ", interesses: [], bolsista: false })).toBe("Preencha: Escola, Interesses.");
    expect(motivoDosCampos(obrigatorios, { escola: "Aurora", interesses: ["Integral"], bolsista: false })).toBeNull();
  });
});

describe("ehChaveDoSistema", () => {
  it("rastreio, anúncio e canal são do sistema; o resto é da empresa", () => {
    for (const chave of ["utm_source", "gclid", "channel", "channel_contact_id", "anuncio_id", "external_id"]) expect(ehChaveDoSistema(chave)).toBe(true);
    expect(ehChaveDoSistema("serie")).toBe(false);
  });
});

describe("valorDoCampoParaExibir", () => {
  it("mostra cada tipo como a pessoa lê", () => {
    expect(valorDoCampoParaExibir(BOLSISTA, true)).toBe("Sim");
    expect(valorDoCampoParaExibir(BOLSISTA, false)).toBe("Não");
    expect(valorDoCampoParaExibir(INTERESSES, ["Integral", "Bilíngue"])).toBe("Integral, Bilíngue");
    expect(valorDoCampoParaExibir(VISITA, "2026-11-20")).toBe("20/11/2026");
    expect(valorDoCampoParaExibir(ALUNOS, 1200)).toBe("1.200");
    expect(valorDoCampoParaExibir(SERIE, "2º ano")).toBe("2º ano");
  });

  it("sem valor devolve null, para a ficha não mostrar linha vazia", () => {
    expect(valorDoCampoParaExibir(SERIE, "")).toBeNull();
    expect(valorDoCampoParaExibir(INTERESSES, [])).toBeNull();
    expect(valorDoCampoParaExibir(ALUNOS, undefined)).toBeNull();
    expect(valorDoCampoParaExibir(BOLSISTA, undefined)).toBeNull();
  });
});
