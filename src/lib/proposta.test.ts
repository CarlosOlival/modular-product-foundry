import { describe, expect, it } from "vitest";
import {
  deveMoverParaProposta, etapaDeProposta, linkDoEmail, linkDoWhatsapp, numeroDaProposta, textoDeEnvio, totaisDaProposta, validadeAte,
} from "./proposta";

const etapas = [
  { id: "a", name: "Prospecção", order: 0 },
  { id: "b", name: "Qualificação", order: 1 },
  { id: "c", name: "Proposta", order: 2 },
  { id: "d", name: "Negociação", order: 3 },
];

describe("etapa de proposta", () => {
  it("acha a etapa pelo nome, inclusive orçamento, e ignora quem não tem", () => {
    expect(etapaDeProposta(etapas)?.id).toBe("c");
    expect(etapaDeProposta([{ id: "x", name: "Orçamento enviado", order: 5 }])?.id).toBe("x");
    expect(etapaDeProposta([{ id: "y", name: "Fechamento", order: 1 }])).toBeNull();
    expect(etapaDeProposta(null)).toBeNull();
    // Nomes parecidos não são a etapa de envio.
    expect(etapaDeProposta([
      { id: "r", name: "Proposta recusada", order: 0 }, { id: "a", name: "Aceite de proposta", order: 1 }, { id: "p", name: "Proposta", order: 2 },
    ])?.id).toBe("p");
    expect(etapaDeProposta([{ id: "x", name: "Pós-proposta", order: 0 }, { id: "z", name: "Contraproposta", order: 1 }])).toBeNull();
  });

  it("só anda para a frente", () => {
    const proposta = etapas[2];
    expect(deveMoverParaProposta(etapas[0], proposta)).toBe(true);
    expect(deveMoverParaProposta(etapas[2], proposta)).toBe(false);
    expect(deveMoverParaProposta(etapas[3], proposta)).toBe(false);
    expect(deveMoverParaProposta(null, proposta)).toBe(true);
    expect(deveMoverParaProposta(etapas[0], null)).toBe(false);
  });
});

describe("totais da proposta", () => {
  it("separa à vista (único mais adesão), mensal e anual, cada um como é cobrado", () => {
    const t = totaisDaProposta([
      { nome: "Implantação", descricao: null, quantidade: 1, precoUnitario: 1000, cobranca: "one_time", adesaoUnitaria: 0 },
      { nome: "Plano", descricao: null, quantidade: 2, precoUnitario: 200, cobranca: "monthly", adesaoUnitaria: 50 },
      { nome: "Suporte anual", descricao: null, quantidade: 1, precoUnitario: 1200, cobranca: "yearly", adesaoUnitaria: 0 },
    ]);
    expect(t.linhas[1].subtotal).toBe(400);
    expect(t.linhas[1].adesao).toBe(100);
    expect(t.adesoes).toBe(100);
    expect(t.aVista).toBe(1100);
    expect(t.mensal).toBe(400);
    expect(t.anual).toBe(1200);
    expect(t.somaDosItens).toBe(2700);
  });

  it("só item anual não vira 'por mês'; cobrança desconhecida ou zero cai em à vista", () => {
    const anual = totaisDaProposta([{ nome: "Plano", descricao: null, quantidade: 1, precoUnitario: 1200, cobranca: "yearly", adesaoUnitaria: 0 }]);
    expect(anual.mensal).toBe(0);
    expect(anual.anual).toBe(1200);
    const estranho = totaisDaProposta([
      { nome: "X", descricao: null, quantidade: 3, precoUnitario: 10, cobranca: "quinzenal", adesaoUnitaria: 0 },
      { nome: "Y", descricao: null, quantidade: 0, precoUnitario: 99, cobranca: null, adesaoUnitaria: 0 },
    ]);
    expect(estranho.aVista).toBe(30);
    expect(estranho.somaDosItens).toBe(30);
  });
});

describe("validade, número e envio", () => {
  it("validade soma os dias; número é o começo do id", () => {
    expect(validadeAte(new Date("2026-10-28T12:00:00"), 15).toISOString().slice(0, 10)).toBe("2026-11-12");
    expect(validadeAte(new Date("2026-10-28T12:00:00"), Number.NaN).toISOString().slice(0, 10)).toBe("2026-11-12");
    expect(validadeAte(new Date("2026-10-28T12:00:00"), 0).toISOString().slice(0, 10)).toBe("2026-11-12");
    expect(validadeAte(new Date("2026-01-01T12:00:00"), 9999).toISOString().slice(0, 10)).toBe("2027-01-01");
    expect(numeroDaProposta("20e7db8c-fd78-4560-9814-ac3ce01f56c6")).toBe("20E7DB8C");
  });

  it("texto e links de envio", () => {
    const texto = textoDeEnvio({ primeiroNome: "Ana", empresa: "Acme", titulo: "Plano Anual", validade: new Date("2026-11-12"), formatarData: () => "12/11/2026" });
    expect(texto).toBe("Olá, Ana! Segue a proposta da Acme para Plano Anual, válida até 12/11/2026. Qualquer dúvida é só responder por aqui.");
    expect(linkDoWhatsapp("(11) 98888-7777", "oi")).toBe("https://wa.me/5511988887777?text=oi");
    expect(linkDoWhatsapp("5511988887777", "oi")).toBe("https://wa.me/5511988887777?text=oi");
    expect(linkDoWhatsapp("123", "oi")).toBeNull();
    // 10 ou 11 dígitos são tratados como Brasil; número de fora precisa vir com o DDI (12 dígitos ou mais).
    expect(linkDoWhatsapp("+44 20 7946 0958", "oi")).toBe("https://wa.me/442079460958?text=oi");
    expect(linkDoEmail("a@b.com", "Proposta", "oi")).toBe("mailto:a%40b.com?subject=Proposta&body=oi");
    expect(linkDoEmail("a@b.com?bcc=x@y.com", "Proposta", "oi")).toBeNull();
    expect(linkDoEmail("a@b.com&cc=x", "Proposta", "oi")).toBeNull();
    expect(linkDoEmail(null, "Proposta", "oi")).toBeNull();
  });
});
