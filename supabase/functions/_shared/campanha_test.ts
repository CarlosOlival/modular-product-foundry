import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  agendadaVencida, type ContatoDaCampanha, destinoEhDoContato, lerVariaveis, mapaDeVariaveisInvalido, motivoParaNaoEnviar,
  parametrosDaCampanha, parametrosDoTexto, textoDaCampanha, variavelVazia,
} from "./campanha.ts";

const agora = new Date("2026-10-28T12:00:00Z");

Deno.test("agendada com hora vencida sai; futura e sem hora não", () => {
  assertEquals(agendadaVencida({ status: "scheduled", scheduled_at: "2026-10-28T11:59:00Z" }, agora), true);
  assertEquals(agendadaVencida({ status: "scheduled", scheduled_at: "2026-10-28T12:00:00Z" }, agora), true);
  assertEquals(agendadaVencida({ status: "scheduled", scheduled_at: "2026-10-28T12:01:00Z" }, agora), false);
  assertEquals(agendadaVencida({ status: "scheduled", scheduled_at: null }, agora), false);
  assertEquals(agendadaVencida({ status: "draft", scheduled_at: "2026-10-28T11:00:00Z" }, agora), false);
  assertEquals(agendadaVencida({ status: "scheduled", scheduled_at: "nunca" }, agora), false);
});

Deno.test("concluída, cancelada e em envio recente não saem de novo", () => {
  assertEquals(motivoParaNaoEnviar({ status: "completed" }, agora), "Campanha já concluída.");
  assertEquals(motivoParaNaoEnviar({ status: "draft", is_demo: true }, agora), "Campanha de demonstração não é enviada.");
  assertEquals(motivoParaNaoEnviar({ status: "cancelled" }, agora), "Campanha cancelada.");
  assertEquals(motivoParaNaoEnviar({ status: "sending", started_at: "2026-10-28T11:55:00Z" }, agora), "Campanha já está em envio.");
});

const ana: ContatoDaCampanha = {
  first_name: "Ana", last_name: "Souza", email: "ana@escola.com", telefone: "5511999998888", empresa: "Escola Aurora",
};

Deno.test("variáveis da campanha: cada {{n}} recebe o dado do contato escolhido, na ordem", () => {
  const variaveis = lerVariaveis([{ fonte: "nome" }, { fonte: "empresa" }, { fonte: "fixo", valor: "amanhã às 10h" }]);
  assertEquals(parametrosDaCampanha(variaveis, ana), ["Ana", "Escola Aurora", "amanhã às 10h"]);
  assertEquals(
    parametrosDaCampanha(lerVariaveis([{ fonte: "nome_completo" }, { fonte: "sobrenome" }, { fonte: "email" }, { fonte: "telefone" }]), ana),
    ["Ana Souza", "Souza", "ana@escola.com", "5511999998888"],
  );
});

Deno.test("variáveis da campanha: dado que falta no contato usa o texto reserva; sem reserva fica vazio", () => {
  const semEmpresa = { ...ana, empresa: null, last_name: null };
  assertEquals(parametrosDaCampanha(lerVariaveis([{ fonte: "empresa", valor: "sua escola" }]), semEmpresa), ["sua escola"]);
  assertEquals(parametrosDaCampanha(lerVariaveis([{ fonte: "empresa" }]), semEmpresa), [""]);
  assertEquals(parametrosDaCampanha(lerVariaveis([{ fonte: "nome_completo" }]), semEmpresa), ["Ana"]);
  assertEquals(parametrosDaCampanha(lerVariaveis([{ fonte: "nome" }]), null), [""]);
});

Deno.test("variáveis da campanha: valor sem quebra de linha, que o WhatsApp recusa em variável", () => {
  assertEquals(parametrosDaCampanha(lerVariaveis([{ fonte: "fixo", valor: " linha 1\nlinha 2\t fim " }]), ana), ["linha 1 linha 2 fim"]);
});

Deno.test("variáveis da campanha: cada valor é cortado no limite do WhatsApp", () => {
  const longo = { ...ana, first_name: "A".repeat(2000) };
  assertEquals(parametrosDaCampanha(lerVariaveis([{ fonte: "nome" }]), longo)[0].length, 1024);
});

Deno.test("mapa de variáveis que não dá para ler é apontado, em vez de cair no caminho antigo", () => {
  assertEquals(mapaDeVariaveisInvalido([{ fonte: "cpf" }]), true);
  assertEquals(mapaDeVariaveisInvalido("nome"), true);
  assertEquals(mapaDeVariaveisInvalido([]), false);
  assertEquals(mapaDeVariaveisInvalido(null), false);
  assertEquals(mapaDeVariaveisInvalido([{ fonte: "nome" }]), false);
});

Deno.test("o destino precisa ser do contato: mesmo número, com ou sem máscara, e mesma organização", () => {
  const contato = { org_id: "org-1", phone: "(11) 3333-4444", whatsapp_phone: "+55 11 99999-8888", custom_fields: {} };
  const alvo = { orgId: "org-1", destino: "5511999998888", canal: "whatsapp" };
  assertEquals(destinoEhDoContato(contato, alvo), true);
  assertEquals(destinoEhDoContato(contato, { ...alvo, destino: "1133334444" }), true);
  assertEquals(destinoEhDoContato(contato, { ...alvo, destino: "5511900000000" }), false);
  assertEquals(destinoEhDoContato(contato, { ...alvo, orgId: "org-2" }), false);
  assertEquals(destinoEhDoContato({ org_id: "org-1" }, alvo), false);
  assertEquals(destinoEhDoContato(contato, { ...alvo, destino: "" }), false);
});

Deno.test("o destino precisa ser do contato: nos outros canais vale o identificador gravado no contato", () => {
  const contato = { org_id: "org-1", custom_fields: { channel: "instagram", channel_contact_id: "ig_123" } };
  assertEquals(destinoEhDoContato(contato, { orgId: "org-1", destino: "ig_123", canal: "instagram" }), true);
  assertEquals(destinoEhDoContato(contato, { orgId: "org-1", destino: "ig_999", canal: "instagram" }), false);
  assertEquals(destinoEhDoContato({ org_id: "org-1", custom_fields: "x" }, { orgId: "org-1", destino: "ig_123", canal: "instagram" }), false);
});

Deno.test("variáveis gravadas são dado: fonte desconhecida, formato errado e lista longa demais não valem", () => {
  assertEquals(lerVariaveis(null), []);
  assertEquals(lerVariaveis("nome"), []);
  assertEquals(lerVariaveis([{ fonte: "cpf" }]), []);
  assertEquals(lerVariaveis([{ fonte: "nome" }, "empresa"]), []);
  assertEquals(lerVariaveis([{ fonte: "nome", valor: 12 }]), [{ fonte: "nome", valor: "" }]);
  assertEquals(lerVariaveis(Array.from({ length: 21 }, () => ({ fonte: "nome" }))), []);
});

Deno.test("campanha antiga, sem mapa: os valores saem dos {{nome}} e {{empresa}} do texto, na ordem", () => {
  assertEquals(parametrosDoTexto("Olá {{nome}}, a {{empresa}} foi selecionada", ana), ["Ana", "Escola Aurora"]);
  assertEquals(textoDaCampanha("Olá {{nome}}, a {{empresa}} foi selecionada", ana), "Olá Ana, a Escola Aurora foi selecionada");
  // O defeito relatado: {{1}} no texto não é campo do contato e saía vazio para a Meta.
  assertEquals(parametrosDoTexto("Olá {{1}}", ana), [""]);
});

Deno.test("variável vazia é apontada pelo número antes do envio", () => {
  assertEquals(variavelVazia(["Ana", "", "x"]), 2);
  assertEquals(variavelVazia(["Ana", "  "]), 2);
  assertEquals(variavelVazia(["Ana"]), null);
  assertEquals(variavelVazia([]), null);
});

Deno.test("em envio travado há mais de 10 min pode retomar", () => {
  assertEquals(motivoParaNaoEnviar({ status: "sending", started_at: "2026-10-28T11:40:00Z" }, agora), null);
  assertEquals(motivoParaNaoEnviar({ status: "scheduled" }, agora), null);
  assertEquals(motivoParaNaoEnviar({ status: "draft" }, agora), null);
});
