import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { POLITICA_PADRAO, acaoDaAfirmacaoAgenda, agendamentoFoiSalvo, corrigirAno, instrucaoAgenda, confirmacaoAgendaPermitida, evidenciaConfere, instanteNoFuso, partesNoFuso, sincronizarComCalendario, validarPedido } from "./agenda.ts";

const FUSO = "America/Sao_Paulo";

Deno.test("instanteNoFuso converte hora local de São Paulo para UTC", () => {
  const d = instanteNoFuso("2026-10-06", "09:30", FUSO)!;
  assertEquals(d.toISOString(), "2026-10-06T12:30:00.000Z");
  const p = partesNoFuso(d, FUSO);
  assertEquals([p.hora, p.minuto, p.diaSemana], [9, 30, 2]);
  assertEquals(instanteNoFuso("2026-13-01", "09:00", FUSO), null);
  assertEquals(instanteNoFuso("2026-02-30", "09:00", FUSO), null);
});

Deno.test("validarPedido aplica antecedência, dias, expediente e duração", () => {
  const agora = new Date("2026-10-05T12:00:00.000Z"); // segunda 09:00 em SP
  const ok = validarPedido(POLITICA_PADRAO, FUSO, "2026-10-06", "10:00", null, agora);
  assertEquals(ok.ok, true);
  assertEquals(validarPedido(POLITICA_PADRAO, FUSO, "2026-10-05", "09:30", null, agora).ok ? "" : (validarPedido(POLITICA_PADRAO, FUSO, "2026-10-05", "09:30", null, agora) as { codigo: string }).codigo, "minimum_notice");
  assertEquals((validarPedido(POLITICA_PADRAO, FUSO, "2026-10-04", "10:00", null, agora) as { codigo: string }).codigo, "date_in_past");
  assertEquals((validarPedido(POLITICA_PADRAO, FUSO, "2026-10-10", "10:00", null, agora) as { codigo: string }).codigo, "weekday_not_allowed");
  assertEquals((validarPedido(POLITICA_PADRAO, FUSO, "2026-10-06", "17:45", null, agora) as { codigo: string }).codigo, "outside_business_hours");
  assertEquals((validarPedido(POLITICA_PADRAO, FUSO, "2026-10-06", "10:00", 5, agora) as { codigo: string }).codigo, "invalid_duration");
  assertEquals((validarPedido(POLITICA_PADRAO, FUSO, "2027-01-06", "10:00", null, agora) as { codigo: string }).codigo, "maximum_advance");
  assertEquals((validarPedido(POLITICA_PADRAO, FUSO, "amanhã", "10h", null, agora) as { codigo: string }).codigo, "invalid_date_time");
});

Deno.test("evidência literal precisa estar nas últimas mensagens do lead, sem acento e sem maiúscula", () => {
  const historico = ["oi, quero saber preços", "Pode ser terça às 10h? Fechado então, terça 10h."];
  assertEquals(evidenciaConfere("fechado então, terça 10h", historico), true);
  assertEquals(evidenciaConfere("FECHADO ENTAO, TERCA 10H", historico), true);
  assertEquals(evidenciaConfere("quinta às 14h", historico), false);
  assertEquals(evidenciaConfere("oi", historico), false);
  assertEquals(evidenciaConfere("", historico), false);
});

Deno.test("confirmação de agenda só passa depois de resultado salvo com id", () => {
  const confirmacao = "Perfeito! Nova reunião agendada para terça-feira, 22/12, às 16h.";
  assertEquals(confirmacaoAgendaPermitida(confirmacao, 0), false);
  assertEquals(confirmacaoAgendaPermitida(confirmacao, 1), true);
  assertEquals(confirmacaoAgendaPermitida("Pronto, reunião remarcada para amanhã.", 0), false);
  assertEquals(confirmacaoAgendaPermitida("Reunião cancelada conforme pedido.", 0), false);
  assertEquals(confirmacaoAgendaPermitida("Posso confirmar o agendamento desse horário?", 0), true);
  assertEquals(agendamentoFoiSalvo(JSON.stringify({ ok: true, reuniao_id: "reuniao-1" })), true);
  assertEquals(agendamentoFoiSalvo(JSON.stringify({ ok: true })), false);
  assertEquals(agendamentoFoiSalvo(JSON.stringify({ ok: false, motivo: "falha ao gravar" })), false);
  assertEquals(acaoDaAfirmacaoAgenda("Nova reunião agendada para 22/12."), "agendar_reuniao");
  assertEquals(acaoDaAfirmacaoAgenda("Reunião remarcada para amanhã."), "remarcar_reuniao");
  assertEquals(acaoDaAfirmacaoAgenda("Reunião cancelada."), "cancelar_reuniao");
  assertEquals(acaoDaAfirmacaoAgenda("Posso confirmar o agendamento?"), null);
});

Deno.test("falha do calendário externo usa o grant atual, registra o erro e não apaga a reunião", async () => {
  const appointmentId = "reuniao-local-1";
  const updates: { tabela: string; campos: Record<string, unknown> }[] = [];
  const urls: string[] = [];
  const ap = {
    id: appointmentId, org_id: "org-1", owner_id: "dono-1", status: "scheduled", external_event_id: null,
    title: "Reunião de teste", description: null, starts_at: "2026-12-22T19:00:00Z", ends_at: "2026-12-22T19:30:00Z",
    timezone: "America/Sao_Paulo", meeting_url: null, contacts: null,
  };
  const integracao = {
    id: "integracao-nova", org_id: "org-1", user_id: "dono-1", grant_id: "grant-novo", grant_provider: "google",
    account_email: "bbranding.consultoria@gmail.com", calendar_id: "primary", status: "connected", sync_enabled: true,
    create_meet: true, api_base: null,
  };
  const admin = {
    from(tabela: string) {
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: () => Promise.resolve({ data: tabela === "appointments" ? ap : tabela === "calendar_integrations" ? integracao : null }),
        update: (campos: Record<string, unknown>) => ({
          eq: () => {
            updates.push({ tabela, campos });
            return Promise.resolve({ error: null });
          },
        }),
      };
      return query;
    },
    rpc: (_nome: string, args: { _service?: string }) => Promise.resolve({ data: args._service === "nylas_client_id" ? "client-id" : "api-key" }),
  } as unknown as Parameters<typeof sincronizarComCalendario>[0];

  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = (input) => {
    urls.push(String(input));
    return Promise.resolve(new Response(JSON.stringify({ error: { message: "grant apagado" } }), { status: 410, headers: { "Content-Type": "application/json" } }));
  };
  try {
    const resultado = await sincronizarComCalendario(admin, appointmentId);
    assertEquals(resultado, { status: "error", erro: "grant apagado" });
    assertEquals(urls.length > 0 && urls.every((url) => url.includes("/v3/grants/grant-novo/")), true);
    assertEquals(urls.some((url) => url.includes("grant-antigo")), false);
    const erroReuniao = updates.find((u) => u.tabela === "appointments" && u.campos.calendar_sync_status === "error");
    assertEquals(erroReuniao?.campos.calendar_sync_error, "grant apagado");
    assertEquals(updates.some((u) => u.tabela === "calendar_integrations" && u.campos.last_error === "grant apagado"), true);
    assertEquals(updates.some((u) => u.campos.status === "cancelled"), false);
  } finally {
    globalThis.fetch = fetchOriginal;
  }
});

Deno.test("confirmação curta do cliente (ok, sim, pode) vale como evidência", () => {
  const historico = ["Agendar reunião para segunda", "17h", "Pode", "Ok"];
  assertEquals(evidenciaConfere("Ok", historico), true);
  assertEquals(evidenciaConfere("Pode", historico), true);
  assertEquals(evidenciaConfere("Sim", ["17h", "Sim!"]), true);
  // Precisa ser a mensagem inteira do cliente, e recente.
  assertEquals(evidenciaConfere("Sim", historico), false);
  assertEquals(evidenciaConfere("ok", ["ok", "a", "b", "c"]), false);
  assertEquals(evidenciaConfere("ok", ["não sei, ok talvez"]), false);
  // Não vale para cancelar.
  // No cancelamento, só quando o próprio cliente pediu para cancelar antes.
  assertEquals(evidenciaConfere("Ok", historico, "cancelar"), false);
  assertEquals(evidenciaConfere("Sim", ["Quero cancelar a reunião", "Sim"], "cancelar"), true);
});

Deno.test("data com ano passado vira a próxima ocorrência do mesmo dia e mês", () => {
  const agora = new Date("2026-12-11T19:14:00Z");
  const fuso = "America/Sao_Paulo";
  assertEquals(corrigirAno("2025-12-15", fuso, agora), "2026-12-15");
  assertEquals(corrigirAno("2025-01-05", fuso, agora), "2027-01-05");
  assertEquals(corrigirAno("2026-12-15", fuso, agora), "2026-12-15");
  assertEquals(corrigirAno("2027-01-05", fuso, agora), "2027-01-05");
  assertEquals(instrucaoAgenda(POLITICA_PADRAO, fuso, agora).includes("2026-12-11"), true);
});
