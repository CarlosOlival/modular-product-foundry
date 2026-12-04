// deno test supabase/functions/_shared/sala_test.ts
import { assert, assertEquals, assertNotEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  aguardandoNaMetadata, conviteValido, ehConvidado, formatoDeConvite, gerarConvite, hashConvite, identidadeMembro,
  membroPodeEntrar, metadataParticipante, moduloSalaLigado, nomeDaSala, nomeDeConvidado, permissoesDoToken,
  statusAoEntrar, VALIDADE_APOS_FIM_MS, VALIDADE_SEM_REUNIAO_MS, validadeDoConvite,
} from "./sala.ts";

const AGORA = new Date("2026-10-28T10:00:00Z");

Deno.test("convite vence 1 h depois do fim previsto da reunião", () => {
  const fim = "2026-10-28T11:00:00Z";
  assertEquals(validadeDoConvite(fim, AGORA).getTime(), new Date(fim).getTime() + VALIDADE_APOS_FIM_MS);
});

Deno.test("reunião que já passou ainda ganha 1 h a partir de agora", () => {
  const fimPassado = "2026-10-28T08:00:00Z";
  assertEquals(validadeDoConvite(fimPassado, AGORA).getTime(), AGORA.getTime() + VALIDADE_APOS_FIM_MS);
});

Deno.test("sem reunião marcada, vale 3 h a partir da criação; data inválida cai na mesma regra", () => {
  assertEquals(validadeDoConvite(null, AGORA).getTime(), AGORA.getTime() + VALIDADE_SEM_REUNIAO_MS);
  assertEquals(validadeDoConvite("nada", AGORA).getTime(), AGORA.getTime() + VALIDADE_SEM_REUNIAO_MS);
});

Deno.test("convite tem 43 caracteres base64url e nunca repete", () => {
  const a = gerarConvite();
  const b = gerarConvite();
  assert(formatoDeConvite(a));
  assert(formatoDeConvite(b));
  assertNotEquals(a, b);
  assertEquals(formatoDeConvite("curto"), false);
  assertEquals(formatoDeConvite(`${a}/`), false);
  assertEquals(formatoDeConvite(null), false);
});

Deno.test("hash é SHA-256 em hex e não é o próprio token", async () => {
  const h = await hashConvite("abc");
  assertEquals(h, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assertEquals(h.length, 64);
});

Deno.test("convite válido: hash igual, dentro do prazo, sala aberta", async () => {
  const token = gerarConvite();
  const hash = await hashConvite(token);
  const expiraEm = new Date(AGORA.getTime() + 60_000).toISOString();
  assertEquals(conviteValido({ hashGuardado: hash, hashRecebido: await hashConvite(token), expiraEm, status: "scheduled", agora: AGORA }), { ok: true });
});

Deno.test("convite recusado: cancelado, errado, vencido ou sala encerrada", async () => {
  const hash = await hashConvite("t1");
  const outro = await hashConvite("t2");
  const futuro = new Date(AGORA.getTime() + 60_000).toISOString();
  const passado = new Date(AGORA.getTime() - 1).toISOString();
  assertEquals(conviteValido({ hashGuardado: null, hashRecebido: hash, expiraEm: futuro, status: "live", agora: AGORA }), { ok: false, motivo: "invalido" });
  assertEquals(conviteValido({ hashGuardado: hash, hashRecebido: outro, expiraEm: futuro, status: "live", agora: AGORA }), { ok: false, motivo: "invalido" });
  assertEquals(conviteValido({ hashGuardado: hash, hashRecebido: hash, expiraEm: passado, status: "live", agora: AGORA }), { ok: false, motivo: "vencido" });
  assertEquals(conviteValido({ hashGuardado: hash, hashRecebido: hash, expiraEm: "nada", status: "live", agora: AGORA }), { ok: false, motivo: "vencido" });
  // Revogado: o hash fica, a validade some.
  assertEquals(conviteValido({ hashGuardado: hash, hashRecebido: hash, expiraEm: null, status: "live", agora: AGORA }), { ok: false, motivo: "sem_convite" });
  // Encerrada vence qualquer outro motivo.
  assertEquals(conviteValido({ hashGuardado: hash, hashRecebido: hash, expiraEm: futuro, status: "ended", agora: AGORA }), { ok: false, motivo: "encerrada" });
  assertEquals(conviteValido({ hashGuardado: hash, hashRecebido: hash, expiraEm: null, status: "ended", agora: AGORA }), { ok: false, motivo: "encerrada" });
});

Deno.test("nome do convidado: aparado, sem controle, 2 a 80 caracteres", () => {
  assertEquals(nomeDeConvidado("  Ana   Souza \n"), "Ana Souza");
  assertEquals(nomeDeConvidado("A"), null);
  assertEquals(nomeDeConvidado("x".repeat(81)), null);
  assertEquals(nomeDeConvidado(42), null);
  assertEquals(nomeDeConvidado("Jo\u0000ão"), "João");
});

Deno.test("identidades: convidado começa com guest-, membro com user-", () => {
  assert(ehConvidado("guest-123"));
  assertEquals(ehConvidado(identidadeMembro("u1")), false);
  assertEquals(identidadeMembro("u1"), "user-u1");
  assertEquals(nomeDaSala("abc"), "crm-abc");
});

Deno.test("estados da sala: anfitrião abre (live), membro não muda, encerrada não volta", () => {
  assertEquals(statusAoEntrar("scheduled", true), "live");
  assertEquals(statusAoEntrar("lobby", true), "live");
  assertEquals(statusAoEntrar("scheduled", false), "scheduled");
  assertEquals(statusAoEntrar("live", false), "live");
  assertEquals(statusAoEntrar("ended", true), "ended");
  assertEquals(membroPodeEntrar("ended"), false);
  assertEquals(membroPodeEntrar("live"), true);
});

Deno.test("sala de espera na metadata do participante", () => {
  assert(aguardandoNaMetadata(metadataParticipante(true)));
  assertEquals(aguardandoNaMetadata(metadataParticipante(false)), false);
  assertEquals(aguardandoNaMetadata(""), false);
  assertEquals(aguardandoNaMetadata("não é json"), false);
});

Deno.test("módulo desligado por padrão; só true explícito liga", () => {
  assertEquals(moduloSalaLigado(null), false);
  assertEquals(moduloSalaLigado({}), false);
  assertEquals(moduloSalaLigado({ sala_reuniao: "sim" }), false);
  assertEquals(moduloSalaLigado({ sala_reuniao: true }), true);
});

Deno.test("permissões: só o anfitrião é roomAdmin; convidado começa sem publicar nem assistir", () => {
  assertEquals(permissoesDoToken("anfitriao").roomAdmin, true);
  assertEquals(permissoesDoToken("membro"), { canPublish: true, canSubscribe: true, canPublishData: true, roomAdmin: false });
  assertEquals(permissoesDoToken("convidado"), { canPublish: false, canSubscribe: false, canPublishData: false, roomAdmin: false });
});

import {
  ataEmTexto, ataVazia, caminhoDaGravacao, lerAta, lerMensagemDeepgram, lerMetadataDaSala, metadataDaSala, prazoValido, rotuloDoFalante,
  tituloDaTarefa, transcricaoEmTexto,
} from "./sala.ts";

Deno.test("metadata da sala: gravando e transcrevendo, com o que já estava", () => {
  assertEquals(lerMetadataDaSala(null), { gravando: false, transcrevendo: false });
  assertEquals(lerMetadataDaSala("x"), { gravando: false, transcrevendo: false });
  const m = metadataDaSala(null, { gravando: true });
  assertEquals(lerMetadataDaSala(m), { gravando: true, transcrevendo: false });
  assertEquals(lerMetadataDaSala(metadataDaSala(m, { transcrevendo: true })), { gravando: true, transcrevendo: true });
  assertEquals(caminhoDaGravacao("org", "sala", "EG_abc/../x"), "org/sala-EG_abcx.ogg");
  assertEquals(caminhoDaGravacao("org", "sala", ""), "org/sala-egress.ogg");
});

Deno.test("mensagem do Deepgram: só Results com texto; falante é o mais frequente", () => {
  assertEquals(lerMensagemDeepgram("não é json"), null);
  assertEquals(lerMensagemDeepgram(JSON.stringify({ type: "Metadata" })), null);
  assertEquals(lerMensagemDeepgram(JSON.stringify({ type: "Results", is_final: true, channel: { alternatives: [{ transcript: "   " }] } })), null);
  const r = lerMensagemDeepgram(JSON.stringify({
    type: "Results", is_final: true,
    channel: { alternatives: [{ transcript: "  Bom dia,   tudo bem? ", words: [{ speaker: 1 }, { speaker: 1 }, { speaker: 0 }] }] },
  }));
  assertEquals(r, { texto: "Bom dia, tudo bem?", final: true, falante: 1 });
  const parcial = lerMensagemDeepgram(JSON.stringify({ type: "Results", is_final: false, channel: { alternatives: [{ transcript: "Bom" }] } }));
  assertEquals(parcial, { texto: "Bom", final: false, falante: null });
  assertEquals(rotuloDoFalante(0), "Falante 1");
  assertEquals(rotuloDoFalante(2), "Falante 3");
  assertEquals(rotuloDoFalante(null), "Alguém");
});

Deno.test("transcrição em texto recorta pelo fim", () => {
  const t = [{ participant_name: "A", text: "x".repeat(30) }, { participant_name: "B", text: "y".repeat(30) }];
  const inteira = transcricaoEmTexto(t);
  assertEquals(inteira, `A: ${"x".repeat(30)}\nB: ${"y".repeat(30)}`);
  const curta = transcricaoEmTexto(t, 10);
  assert(curta.startsWith("[...]\n"));
  assert(curta.endsWith("y".repeat(10)));
});

Deno.test("ata da IA saneada: limites, prazo só ISO futuro, responsável vazio vira A definir", () => {
  const hoje = new Date("2026-10-28T12:00:00Z");
  const a = lerAta({
    resumo: "  Reunião boa.  ", decisoes: ["Fechar", "", 42], objecoes: [], proximos_passos: ["Mandar proposta"],
    itens: [
      { responsavel: "", tarefa: "Enviar proposta", prazo: "2026-10-30" },
      { responsavel: "Ana", tarefa: "Ligar", prazo: "sexta" },
      { tarefa: "", prazo: "2026-10-30" },
      { responsavel: "Bia", tarefa: "Antiga", prazo: "2026-01-01" },
      "não é objeto",
    ],
  }, hoje);
  assertEquals(a.resumo, "Reunião boa.");
  assertEquals(a.decisoes, ["Fechar", "42"]);
  assertEquals(a.itens, [
    { responsavel: "A definir", tarefa: "Enviar proposta", prazo: "2026-10-30" },
    { responsavel: "Ana", tarefa: "Ligar", prazo: null },
    { responsavel: "Bia", tarefa: "Antiga", prazo: null },
  ]);
  assertEquals(ataVazia(a), false);
  assertEquals(ataVazia(lerAta(null)), true);
  assertEquals(prazoValido("2026-10-27", hoje), "2026-10-27");
  assertEquals(prazoValido("2026-10-26", hoje), null);
  assertEquals(prazoValido("2026-13-01", hoje), null);
  assertEquals(tituloDaTarefa({ responsavel: "A definir", tarefa: "Ligar", prazo: null }), "Ligar");
  assertEquals(tituloDaTarefa({ responsavel: "Ana", tarefa: "Ligar", prazo: null }), "Ana: Ligar");
  const texto = ataEmTexto(a, "https://crm/reuniao/1");
  assert(texto.includes("Tarefas criadas:\n- A definir: Enviar proposta (até 2026-10-30)"));
  assert(texto.endsWith("Transcrição e gravação: https://crm/reuniao/1"));
});

import { hostDeGravacaoPermitido, LEASE_DA_ATA_MS, nomeDaSalaNoCorpo, reservaDaAtaLivre, transcricaoAtiva, TRANSCRICAO_VIVA_MS } from "./sala.ts";

Deno.test("host da gravação: só https no host do LiveKit da organização ou *.livekit.cloud, sem rede interna nem credencial", () => {
  const lk = "wss://meu-projeto.livekit.cloud";
  assert(hostDeGravacaoPermitido("https://meu-projeto.livekit.cloud/egress/x.ogg", lk));
  assert(hostDeGravacaoPermitido("https://storage.livekit.cloud/a/b.ogg?assinatura=1", lk));
  assert(hostDeGravacaoPermitido("https://files.livekit.io/x", lk));
  assertEquals(hostDeGravacaoPermitido("http://meu-projeto.livekit.cloud/x", lk), false);
  assertEquals(hostDeGravacaoPermitido("https://169.254.169.254/latest/meta-data", lk), false);
  assertEquals(hostDeGravacaoPermitido("https://evil.com/x.ogg", lk), false);
  assertEquals(hostDeGravacaoPermitido("https://u:p@meu-projeto.livekit.cloud/x", lk), false);
  assertEquals(hostDeGravacaoPermitido("https://meu-projeto.livekit.cloud.evil.com/x", lk), false);
  assertEquals(hostDeGravacaoPermitido("lixo", lk), false);
});

Deno.test("nome da sala no corpo do webhook: só crm-<uuid>", () => {
  assertEquals(nomeDaSalaNoCorpo(JSON.stringify({ room: { name: "crm-11111111-1111-4111-8111-111111111111" } })), "crm-11111111-1111-4111-8111-111111111111");
  assertEquals(nomeDaSalaNoCorpo(JSON.stringify({ egressInfo: { roomName: "crm-11111111-1111-4111-8111-111111111111" } })), "crm-11111111-1111-4111-8111-111111111111");
  assertEquals(nomeDaSalaNoCorpo(JSON.stringify({ room: { name: "outra-sala" } })), null);
  assertEquals(nomeDaSalaNoCorpo("{"), null);
});

Deno.test("transcrição ativa só com marca e batimento recente", () => {
  const agora = new Date("2026-10-28T10:01:00Z");
  assertEquals(transcricaoAtiva(true, "2026-10-28T10:00:50Z", agora), true);
  assertEquals(transcricaoAtiva(true, new Date(agora.getTime() - TRANSCRICAO_VIVA_MS - 1).toISOString(), agora), false);
  assertEquals(transcricaoAtiva(false, "2026-10-28T10:00:50Z", agora), false);
  assertEquals(transcricaoAtiva(true, null, agora), false);
});

Deno.test("reserva da ata: livre quando nunca reservada ou quando o lease venceu sem ata", () => {
  const agora = new Date("2026-10-28T10:10:00Z");
  assertEquals(reservaDaAtaLivre(null, false, agora), true);
  assertEquals(reservaDaAtaLivre("2026-10-28T10:09:00Z", false, agora), false);
  assertEquals(reservaDaAtaLivre(new Date(agora.getTime() - LEASE_DA_ATA_MS - 1000).toISOString(), false, agora), true);
  assertEquals(reservaDaAtaLivre(null, true, agora), false);
});
