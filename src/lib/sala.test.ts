import { describe, expect, it } from "vitest";
import {
  aguardandoNaMetadata, avisoDeRegistro, colunasDaGrade, ehConvidado, formatarQuando, inicialDoNome, lerAta, lerMetadataDaSala, linkDaSala, linkDoConvidado,
  rotuloDoStatus, textoDoConvite,
} from "./sala";

describe("links da sala", () => {
  it("anfitrião vai para /reuniao/:id e convidado para /r/:token na origem do app", () => {
    expect(linkDaSala("abc")).toBe("/reuniao/abc");
    expect(linkDoConvidado("https://crm.exemplo.com/", "tok")).toBe("https://crm.exemplo.com/r/tok");
    expect(linkDoConvidado("https://crm.exemplo.com", "tok")).toBe("https://crm.exemplo.com/r/tok");
  });
});

describe("status e identidades", () => {
  it("rótulo em português; status desconhecido volta como veio", () => {
    expect(rotuloDoStatus("live")).toBe("Ao vivo");
    expect(rotuloDoStatus("ended")).toBe("Encerrada");
    expect(rotuloDoStatus("x")).toBe("x");
  });

  it("convidado começa com guest-", () => {
    expect(ehConvidado("guest-1")).toBe(true);
    expect(ehConvidado("user-1")).toBe(false);
    expect(ehConvidado(undefined)).toBe(false);
  });

  it("sala de espera vem da metadata do participante", () => {
    expect(aguardandoNaMetadata(JSON.stringify({ aguardando: true }))).toBe(true);
    expect(aguardandoNaMetadata(JSON.stringify({ aguardando: false }))).toBe(false);
    expect(aguardandoNaMetadata("")).toBe(false);
    expect(aguardandoNaMetadata("{")).toBe(false);
  });
});

describe("grade e avatar", () => {
  it("colunas crescem com as pessoas", () => {
    expect(colunasDaGrade(1)).toBe("grid-cols-1");
    expect(colunasDaGrade(2)).toBe("grid-cols-2");
    expect(colunasDaGrade(4)).toBe("grid-cols-2");
    expect(colunasDaGrade(5)).toBe("grid-cols-3");
    expect(colunasDaGrade(12)).toBe("grid-cols-4");
  });

  it("inicial do nome, ou da identidade, ou ?", () => {
    expect(inicialDoNome("ana", undefined)).toBe("A");
    expect(inicialDoNome("", "guest-x")).toBe("G");
    expect(inicialDoNome(undefined, undefined)).toBe("?");
  });
});

describe("texto do convite", () => {
  it("inclui título, data quando houver e o link", () => {
    expect(textoDoConvite("Demo", "https://x/r/t", "28/10, 10:00")).toContain('"Demo" em 28/10, 10:00');
    expect(textoDoConvite("Demo", "https://x/r/t", null)).not.toContain(" em ");
    expect(textoDoConvite("Demo", "https://x/r/t", null)).toContain("https://x/r/t");
  });

  it("formata a data em pt-BR e devolve null para data inválida", () => {
    expect(formatarQuando("não é data")).toBeNull();
    expect(formatarQuando(null)).toBeNull();
    expect(formatarQuando("2026-10-28T13:00:00Z")).toMatch(/\d{2}\/\d{2}, \d{2}:\d{2}/);
  });
});

describe("registro da reunião (gravação e transcrição)", () => {
  it("lê a metadata da sala e monta o aviso", () => {
    expect(lerMetadataDaSala(null)).toEqual({ gravando: false, transcrevendo: false });
    expect(lerMetadataDaSala("{")).toEqual({ gravando: false, transcrevendo: false });
    expect(avisoDeRegistro(lerMetadataDaSala(JSON.stringify({ gravando: true })))).toBe("Esta reunião está sendo gravada.");
    expect(avisoDeRegistro(lerMetadataDaSala(JSON.stringify({ gravando: true, transcrevendo: true })))).toBe("Esta reunião está sendo gravada e transcrita.");
    expect(avisoDeRegistro(lerMetadataDaSala(JSON.stringify({ transcrevendo: true })))).toBe("Esta reunião está sendo transcrita.");
    expect(avisoDeRegistro(lerMetadataDaSala("{}"))).toBeNull();
  });

  it("lê a ata gravada e ignora o que não tem forma", () => {
    expect(lerAta(null)).toBeNull();
    expect(lerAta([])).toBeNull();
    const a = lerAta({ resumo: "ok", decisoes: ["a", 1], itens: [{ tarefa: "x", prazo: "2026-10-30" }, { sem: "tarefa" }, null] });
    expect(a).toEqual({ resumo: "ok", decisoes: ["a"], objecoes: [], proximos_passos: [], itens: [{ responsavel: "A definir", tarefa: "x", prazo: "2026-10-30" }] });
  });
});
