import { describe, expect, it } from "vitest";
import fs from "node:fs";
import {
  MAX_BOTOES, MAX_BOTOES_DE_LINK, MAX_BOTOES_DE_TELEFONE, MAX_CORPO_DO_TEMPLATE, MAX_LINK_DO_BOTAO, MAX_RODAPE_DO_TEMPLATE,
  MAX_TEXTO_DO_BOTAO,
  botoesParaEnvio, formatarWhatsapp, novoBotao, podeAcrescentar, validarBotoes, type BotaoDoTemplate,
} from "./botoesDoTemplate";

const resposta = (text: string): BotaoDoTemplate => ({ type: "QUICK_REPLY", text });

describe("validarBotoes", () => {
  it("aceita template sem botão e com respostas rápidas", () => {
    expect(validarBotoes([])).toBeNull();
    expect(validarBotoes([resposta("Sim"), resposta("Não")])).toBeNull();
  });

  it("explica o que falta em linguagem de quem monta o template", () => {
    expect(validarBotoes([resposta("  ")])).toBe("Todo botão precisa de um texto.");
    expect(validarBotoes([resposta("x".repeat(MAX_TEXTO_DO_BOTAO + 1))])).toBe("O texto do botão pode ter até 25 caracteres.");
    expect(validarBotoes([resposta("Sim"), resposta("sim ")])).toBe("Dois botões não podem ter o mesmo texto.");
    expect(validarBotoes([{ type: "URL", text: "Site", url: "exemplo.com" }])).toBe("O link do botão precisa começar com https://.");
    expect(validarBotoes([{ type: "URL", text: "Site", url: "https://x.com/{{1}}" }])).toBe("O link do botão não pode ter variável.");
    expect(validarBotoes([{ type: "PHONE_NUMBER", text: "Ligar", phone_number: "11 99999-0000" }]))
      .toBe("O telefone do botão precisa estar no formato +5511999990000.");
  });
});

describe("podeAcrescentar", () => {
  it("segue os limites de cada tipo", () => {
    const doisLinks: BotaoDoTemplate[] = [1, 2].map((n) => ({ type: "URL", text: `Site ${n}`, url: "https://x.com" }));
    expect(podeAcrescentar(doisLinks, "URL")).toBe(false);
    expect(podeAcrescentar(doisLinks, "QUICK_REPLY")).toBe(true);
    expect(podeAcrescentar([{ type: "PHONE_NUMBER", text: "Ligar", phone_number: "+5511999990000" }], "PHONE_NUMBER")).toBe(false);
    expect(podeAcrescentar(Array.from({ length: MAX_BOTOES }, (_, i) => resposta(`Opção ${i}`)), "QUICK_REPLY")).toBe(false);
  });
});

describe("botoesParaEnvio", () => {
  it("manda só os campos de cada tipo, sem espaço sobrando", () => {
    expect(botoesParaEnvio([
      { ...novoBotao("QUICK_REPLY"), text: " Sim " },
      { ...novoBotao("URL"), text: "Site", url: " https://x.com " },
      { ...novoBotao("PHONE_NUMBER"), text: "Ligar", phone_number: " +5511999990000 " },
    ])).toEqual([
      { type: "QUICK_REPLY", text: "Sim" },
      { type: "URL", text: "Site", url: "https://x.com" },
      { type: "PHONE_NUMBER", text: "Ligar", phone_number: "+5511999990000" },
    ]);
  });
});

describe("formatarWhatsapp", () => {
  it("separa negrito, itálico e riscado do texto comum", () => {
    expect(formatarWhatsapp("Oi *Maria*, veja _isto_ e ~aquilo~.")).toEqual([
      { texto: "Oi ", estilo: null },
      { texto: "Maria", estilo: "negrito" },
      { texto: ", veja ", estilo: null },
      { texto: "isto", estilo: "italico" },
      { texto: " e ", estilo: null },
      { texto: "aquilo", estilo: "riscado" },
      { texto: ".", estilo: null },
    ]);
  });

  it("corpo no limite, cheio de marcador sem par, é formatado sem demora", () => {
    const texto = "*a ".repeat(Math.floor(MAX_CORPO_DO_TEMPLATE / 3));
    const inicio = performance.now();
    expect(formatarWhatsapp(texto).map((t) => t.texto).join("")).toBe(texto);
    expect(performance.now() - inicio).toBeLessThan(200);
  });

  it("marcador sem par e sublinhado dentro de palavra ficam como estão", () => {
    expect(formatarWhatsapp("2 * 3 = 6")).toEqual([{ texto: "2 * 3 = 6", estilo: null }]);
    expect(formatarWhatsapp("nome_do_template")).toEqual([{ texto: "nome_do_template", estilo: null }]);
  });
});

// As regras do servidor ficam em supabase/functions/_shared/templateWhatsapp.ts
// (Deno não importa daqui). Os limites precisam ser os mesmos nos dois lados.
describe("limites iguais aos do servidor", () => {
  const servidor = fs.readFileSync("supabase/functions/_shared/templateWhatsapp.ts", "utf8");
  const doServidor = (nome: string) => Number(new RegExp(`export const ${nome} = (\\d+);`).exec(servidor)?.[1]);

  it.each([
    ["MAX_BOTOES", MAX_BOTOES],
    ["MAX_BOTOES_DE_LINK", MAX_BOTOES_DE_LINK],
    ["MAX_BOTOES_DE_TELEFONE", MAX_BOTOES_DE_TELEFONE],
    ["MAX_TEXTO_DO_BOTAO", MAX_TEXTO_DO_BOTAO],
    ["MAX_LINK_DO_BOTAO", MAX_LINK_DO_BOTAO],
    ["MAX_CORPO_DO_TEMPLATE", MAX_CORPO_DO_TEMPLATE],
    ["MAX_RODAPE_DO_TEMPLATE", MAX_RODAPE_DO_TEMPLATE],
  ])("%s", (nome, valor) => {
    expect(doServidor(nome)).toBe(valor);
  });
});
