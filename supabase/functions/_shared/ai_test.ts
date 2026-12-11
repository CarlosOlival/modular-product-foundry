// deno test supabase/functions/_shared/ai_test.ts
import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { chamarComFila, ErroIA, filaDeProvedores, type AlvoIA, type PedidoIA } from "./ai.ts";

const pedido: PedidoIA = { tarefa: "chat", maxTokens: 50, messages: [{ role: "user", content: "oi" }] };

const openai: AlvoIA = { provedor: "openai", apiKey: "k-openai", origem: "organizacao" };
const gateway: AlvoIA = { provedor: "gateway", apiKey: "k-lovable", origem: "projeto" };

const respostaOpenAI = (texto: string) =>
  new Response(JSON.stringify({ choices: [{ message: { content: texto } }] }), { status: 200 });

/** Troca o fetch por respostas combinadas por host e devolve os hosts chamados, em ordem. */
function simularFetch(porHost: Record<string, () => Response | Promise<Response>>): { chamados: string[]; desfazer: () => void } {
  const original = globalThis.fetch;
  const chamados: string[] = [];
  globalThis.fetch = ((entrada: string | URL | Request) => {
    const host = new URL(entrada instanceof Request ? entrada.url : String(entrada)).host;
    chamados.push(host);
    const responder = porHost[host];
    if (!responder) return Promise.reject(new Error(`host não esperado: ${host}`));
    return Promise.resolve(responder());
  }) as typeof fetch;
  return { chamados, desfazer: () => { globalThis.fetch = original; } };
}

Deno.test("fila: chaves da organização primeiro, Lovable por último", () => {
  const fila = filaDeProvedores(
    { gemini: "g", anthropic: "a", openai: "o" },
    { anthropic: "a-projeto", lovable: "l" },
  );
  assertEquals(fila.map((a) => `${a.provedor}:${a.origem}`), [
    "anthropic:organizacao", "openai:organizacao", "gemini:organizacao", "anthropic:projeto", "gateway:projeto",
  ]);
});

Deno.test("fila: sem chave própria sobra só o que o projeto tem", () => {
  assertEquals(filaDeProvedores({}, { lovable: "l" }).map((a) => a.provedor), ["gateway"]);
  assertEquals(filaDeProvedores({ openai: "  " }, {}), []);
});

Deno.test("cai para o próximo provedor quando o primeiro falha", async () => {
  const sim = simularFetch({
    "api.openai.com": () => new Response("sem saldo", { status: 429 }),
    "ai.gateway.lovable.dev": () => respostaOpenAI("resposta do reserva"),
  });
  try {
    const r = await chamarComFila(pedido, [openai, gateway]);
    assertEquals(r.texto, "resposta do reserva");
    assertEquals(r.provedor, "gateway");
    assertEquals(sim.chamados, ["api.openai.com", "ai.gateway.lovable.dev"]);
  } finally { sim.desfazer(); }
});

Deno.test("cai para o próximo também quando a rede do primeiro falha", async () => {
  const sim = simularFetch({
    "api.openai.com": () => { throw new TypeError("connection reset"); },
    "ai.gateway.lovable.dev": () => respostaOpenAI("ok"),
  });
  try {
    assertEquals((await chamarComFila(pedido, [openai, gateway])).provedor, "gateway");
  } finally { sim.desfazer(); }
});

Deno.test("não usa o reserva quando o primeiro responde", async () => {
  const sim = simularFetch({ "api.openai.com": () => respostaOpenAI("principal") });
  try {
    const r = await chamarComFila(pedido, [openai, gateway]);
    assertEquals(r.provedor, "openai");
    assertEquals(sim.chamados, ["api.openai.com"]);
  } finally { sim.desfazer(); }
});

Deno.test("todos falharam: devolve o erro do primeiro, que é o que a pessoa configurou", async () => {
  const sim = simularFetch({
    "api.openai.com": () => new Response("sem crédito", { status: 402 }),
    "ai.gateway.lovable.dev": () => new Response("fora do ar", { status: 503 }),
  });
  try {
    const erro = await assertRejects(() => chamarComFila(pedido, [openai, gateway]), ErroIA);
    assertEquals(erro.status, 402);
    // A chave que falhou é da organização: a mensagem aponta para Integrações.
    assertEquals(erro.publico.includes("Configurações > Integrações"), true);
    assertEquals(erro.publico.includes("k-openai"), false);
  } finally { sim.desfazer(); }
});

Deno.test("não recomeça em outro provedor depois que uma ferramenta já rodou", async () => {
  let rodada = 0;
  const sim = simularFetch({
    "api.openai.com": () => {
      rodada++;
      if (rodada > 1) return new Response("caiu no meio", { status: 500 });
      return new Response(JSON.stringify({
        choices: [{ message: { tool_calls: [{ id: "c1", function: { name: "mover_negocio", arguments: "{}" } }] } }],
      }), { status: 200 });
    },
    "ai.gateway.lovable.dev": () => respostaOpenAI("não deveria chegar aqui"),
  });
  let execucoes = 0;
  try {
    await assertRejects(() => chamarComFila({
      ...pedido,
      tools: [{ name: "mover_negocio", description: "move", parameters: { type: "object", properties: {} } }],
      executarFerramenta: () => { execucoes++; return Promise.resolve("movido"); },
    }, [openai, gateway]), ErroIA);
    assertEquals(execucoes, 1);
    assertEquals(sim.chamados, ["api.openai.com", "api.openai.com"]);
  } finally { sim.desfazer(); }
});

Deno.test("fila vazia: erro de configuração, sem chamar ninguém", async () => {
  const erro = await assertRejects(() => chamarComFila(pedido, []), ErroIA);
  assertEquals(erro.status, 500);
});

// Agenda pela IA, 29/10: o modelo pedia ferramenta em todas as rodadas, o loop
// parava no limite e devolvia texto vazio; o ai-reply ficava em silêncio e o
// lead não recebia nada. Na última rodada o modelo é obrigado a responder.
const ferramentas: Pick<PedidoIA, "tools" | "executarFerramenta"> = {
  tools: [{ name: "ver_agenda", description: "horários livres", parameters: { type: "object", properties: {} } }],
  executarFerramenta: () => Promise.resolve("livre às 09:00"),
};

function fetchQueSoQuerFerramenta(formato: "compativel" | "anthropic") {
  const original = globalThis.fetch;
  const corpos: Record<string, unknown>[] = [];
  globalThis.fetch = (async (_e: string | URL | Request, init?: RequestInit) => {
    const corpo = JSON.parse(String(init?.body ?? "{}"));
    corpos.push(corpo);
    const proibido = formato === "anthropic" ? corpo.tool_choice?.type === "none" : corpo.tool_choice === "none";
    if (formato === "anthropic") {
      return new Response(JSON.stringify(proibido
        ? { stop_reason: "end_turn", content: [{ type: "text", text: "Tenho 9h livre. Posso marcar?" }] }
        : { stop_reason: "tool_use", content: [{ type: "tool_use", id: `t${corpos.length}`, name: "ver_agenda", input: {} }] }), { status: 200 });
    }
    return new Response(JSON.stringify({ choices: [{ message: proibido
      ? { content: "Tenho 9h livre. Posso marcar?" }
      : { content: null, tool_calls: [{ id: `t${corpos.length}`, function: { name: "ver_agenda", arguments: "{}" } }] } }] }), { status: 200 });
  }) as typeof fetch;
  return { corpos, desfazer: () => { globalThis.fetch = original; } };
}

Deno.test("ferramentas: no limite de rodadas o modelo responde em texto (formato compatível)", async () => {
  const f = fetchQueSoQuerFerramenta("compativel");
  try {
    const r = await chamarComFila({ ...pedido, ...ferramentas }, [gateway]);
    assertEquals(r.texto, "Tenho 9h livre. Posso marcar?");
    assertEquals(f.corpos.at(-1)?.tool_choice, "none");
    assertEquals(f.corpos.slice(0, -1).every((c) => c.tool_choice !== "none"), true);
  } finally { f.desfazer(); }
});

Deno.test("ferramentas: no limite de rodadas o modelo responde em texto (Anthropic)", async () => {
  const f = fetchQueSoQuerFerramenta("anthropic");
  try {
    const r = await chamarComFila({ ...pedido, ...ferramentas }, [{ provedor: "anthropic", apiKey: "k", origem: "projeto" }]);
    assertEquals(r.texto, "Tenho 9h livre. Posso marcar?");
    assertEquals((f.corpos.at(-1)?.tool_choice as { type?: string })?.type, "none");
  } finally { f.desfazer(); }
});

Deno.test("recuperação da agenda obriga agendar_reuniao na primeira rodada", async () => {
  for (const formato of ["anthropic", "compativel"] as const) {
    const original = globalThis.fetch;
    const corpos: Record<string, unknown>[] = [];
    let execucoes = 0;
    globalThis.fetch = (async (_e: string | URL | Request, init?: RequestInit) => {
      const corpo = JSON.parse(String(init?.body ?? "{}"));
      corpos.push(corpo);
      if (corpos.length === 1 && formato === "anthropic") {
        return new Response(JSON.stringify({ stop_reason: "tool_use", content: [{ type: "tool_use", id: "a1", name: "agendar_reuniao", input: { data: "2026-12-22", hora: "16:00", evidencia: "Ok" } }] }), { status: 200 });
      }
      if (corpos.length === 1) {
        return new Response(JSON.stringify({ choices: [{ message: { content: null, tool_calls: [{ id: "a1", function: { name: "agendar_reuniao", arguments: "{\"data\":\"2026-12-22\",\"hora\":\"16:00\",\"evidencia\":\"Ok\"}" } }] } }] }), { status: 200 });
      }
      return new Response(JSON.stringify(formato === "anthropic"
        ? { stop_reason: "end_turn", content: [{ type: "text", text: "Reunião salva." }] }
        : { choices: [{ message: { content: "Reunião salva." } }] }), { status: 200 });
    }) as typeof fetch;
    try {
      const alvo: AlvoIA = formato === "anthropic"
        ? { provedor: "anthropic", apiKey: "k", origem: "organizacao" }
        : { provedor: "gateway", apiKey: "k", origem: "projeto" };
      const r = await chamarComFila({
        ...pedido,
        tools: [{ name: "agendar_reuniao", description: "salva a reunião", parameters: { type: "object", properties: {} } }],
        forcarFerramenta: "agendar_reuniao",
        executarFerramenta: (nome) => {
          execucoes++;
          assertEquals(nome, "agendar_reuniao");
          return Promise.resolve(JSON.stringify({ ok: true, reuniao_id: "r1" }));
        },
      }, [alvo]);
      assertEquals(r.texto, "Reunião salva.");
      assertEquals(execucoes, 1);
      assertEquals(corpos[0].tool_choice, formato === "anthropic"
        ? { type: "tool", name: "agendar_reuniao" }
        : { type: "function", function: { name: "agendar_reuniao" } });
    } finally {
      globalThis.fetch = original;
    }
  }
});
