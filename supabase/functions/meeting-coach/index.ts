// Coach de reunião (recurso 6): só o ANFITRIÃO, com a sala e o coach ligados
// em Recursos. Lê a transcrição da sala (recortada), o playbook da organização
// (pela sessão de quem chama: nada de id de outra organização) e a base de
// conhecimento do CRM, pede à IA a avaliação do checklist e as dicas, e guarda
// o estado em meeting_rooms.coach. Intervalo mínimo entre análises e só com
// transcrição nova: o custo da IA fica sob controle.
import { chamarIA, extrairJson } from "../_shared/ai.ts";
import { transcricaoEmTexto } from "../_shared/sala.ts";
import {
  lerChecklist, lerEstadoDoCoach, lerResultadoDoCoach, MAXIMO_DE_TRECHOS, MAXIMO_DO_CONHECIMENTO, moduloCoachLigado, montarPromptDoCoach, type Playbook,
  PLAYBOOK_PADRAO, podeAnalisar,
} from "../_shared/coach.ts";
import { acessoASala, clienteAdmin, corsHeaders, ErroDoServidor, json, uuidOuNulo } from "../_shared/salaServidor.ts";

const TRECHOS_PARA_A_BUSCA = 600;
/** Valor que a tela manda para usar o playbook embutido, em vez do padrão da empresa. */
const PLAYBOOK_EMBUTIDO = "padrao";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  const admin = clienteAdmin();
  let corpo: { room_id?: unknown; playbook_id?: unknown; forcar?: unknown; playbook?: unknown };
  try {
    corpo = await req.json();
  } catch {
    return json({ error: "Corpo inválido: envie JSON." }, 400);
  }

  try {
    const acesso = await acessoASala(req, admin, uuidOuNulo(corpo.room_id), { exigirAnfitriao: true });
    if (!acesso.ok) return json({ error: acesso.erro }, acesso.status);
    const { sala, sessao } = acesso;
    const { data: org, error: erroOrg } = await admin.from("organizations").select("modulos").eq("id", sala.org_id).maybeSingle();
    if (erroOrg) throw new ErroDoServidor(`módulos: ${erroOrg.message}`);
    if (!moduloCoachLigado((org as { modulos?: unknown } | null)?.modulos)) return json({ error: "O coach de reunião está desligado. Ligue em Configurações > Recursos." }, 403);
    if (sala.status === "ended") return json({ error: "A reunião já foi encerrada." }, 409);

    const { data: salaCoach, error: erroCoach } = await admin.from("meeting_rooms").select("coach, playbook_id").eq("id", sala.id).maybeSingle();
    if (erroCoach) throw new ErroDoServidor(`coach: ${erroCoach.message}`);
    const anterior = lerEstadoDoCoach((salaCoach as { coach?: unknown } | null)?.coach);

    // Os trechos mais recentes (o que cabe no prompt), na ordem da conversa.
    const { data: trechosDesc, error: erroTrechos } = await admin.from("meeting_transcripts").select("participant_name, text, ts")
      .eq("meeting_room_id", sala.id).eq("is_final", true).order("ts", { ascending: false }).limit(MAXIMO_DE_TRECHOS);
    if (erroTrechos) throw new ErroDoServidor(`transcrição: ${erroTrechos.message}`);
    const trechos = ((trechosDesc ?? []) as { participant_name: string; text: string; ts: string }[]).reverse();
    if (!trechos.length) return json({ error: "Ligue a transcrição: o coach lê a reunião por ela.", motivo: "sem_transcricao" }, 422);
    const ultimoTs = trechos[trechos.length - 1].ts;
    const forcado = corpo.forcar === true;
    const decisao = podeAnalisar(anterior, ultimoTs, forcado);
    if (!decisao.ok) return json({ ok: true, pulado: decisao.motivo, coach: anterior });

    // Reserva atômica da análise: só quem gravou analisando_em segue para a IA; a outra chamada concorrente lê "em_andamento".
    const agora = new Date().toISOString();
    const reservado = { ...(anterior ?? { progresso: 0, checklist: [], dicas: [], analisado_em: new Date(0).toISOString(), playbook_id: null, trechos_lidos: 0 }), analisando_em: agora };
    const reserva = admin.from("meeting_rooms").update({ coach: reservado, updated_at: agora }).eq("id", sala.id).neq("status", "ended");
    const { data: reservou, error: erroReserva } = await (anterior?.analisando_em
      ? reserva.eq("coach->>analisando_em", anterior.analisando_em)
      : anterior ? reserva.eq("coach->>analisado_em", anterior.analisado_em) : reserva.is("coach", null)).select("id");
    if (erroReserva) throw new ErroDoServidor(`reserva: ${erroReserva.message}`);
    if (!reservou?.length) return json({ ok: true, pulado: "em_andamento", coach: anterior });
    const liberar = () => admin.from("meeting_rooms").update({ coach: anterior, updated_at: new Date().toISOString() }).eq("id", sala.id);

    try {
      // Playbook: "padrao" é o embutido; um id é um playbook da organização (pela sessão); sem nada, o padrão da empresa e depois o embutido.
      const pedido = corpo.playbook === PLAYBOOK_EMBUTIDO ? null : uuidOuNulo(corpo.playbook_id) ?? (salaCoach as { playbook_id?: string | null } | null)?.playbook_id ?? null;
      let linha: Record<string, unknown> | null = null;
      if (corpo.playbook !== PLAYBOOK_EMBUTIDO) {
        let consulta = sessao.from("meeting_playbooks").select("id, name, meeting_type, playbook_content, checklist").limit(1);
        consulta = pedido ? consulta.eq("id", pedido) : consulta.eq("is_default", true);
        const { data, error: erroPlaybook } = await consulta.maybeSingle();
        if (erroPlaybook) throw new ErroDoServidor(`playbook: ${erroPlaybook.message}`);
        linha = (data as Record<string, unknown> | null) ?? null;
        if (pedido && !linha && uuidOuNulo(corpo.playbook_id)) { await liberar(); return json({ error: "Playbook não encontrado." }, 404); }
        // Playbook apagado que ficou gravado na sala: cai para o padrão da empresa.
        if (pedido && !linha) {
          const { data: padrao } = await sessao.from("meeting_playbooks").select("id, name, meeting_type, playbook_content, checklist").eq("is_default", true).limit(1).maybeSingle();
          linha = (padrao as Record<string, unknown> | null) ?? null;
        }
      }
      const playbook: Playbook = linha
        ? { id: linha.id as string, name: linha.name as string, meeting_type: linha.meeting_type as string, playbook_content: linha.playbook_content as string, checklist: lerChecklist(linha.checklist) }
        : PLAYBOOK_PADRAO;
      if (!playbook.checklist.length) playbook.checklist = PLAYBOOK_PADRAO.checklist;

      // Base de conhecimento do CRM no lugar da busca do LiveCoach: o que a conversa recente menciona. Fora do ar vira aviso, não silêncio.
      const transcricao = transcricaoEmTexto(trechos);
      const { data: docs, error: erroDocs } = await admin.rpc("buscar_conhecimento", { p_org: sala.org_id, p_consulta: transcricao.slice(-TRECHOS_PARA_A_BUSCA), p_limite: MAXIMO_DO_CONHECIMENTO });
      if (erroDocs) console.error(`[meeting-coach] buscar_conhecimento: ${erroDocs.message}`);
      const conhecimento = ((docs ?? []) as { title: string; content: string }[]).map((d) => ({ title: d.title ?? "", content: d.content ?? "" }));

      const { data: perfil, error: erroPerfil } = await admin.from("profiles").select("full_name").eq("id", sala.host_user_id).maybeSingle();
      if (erroPerfil) console.warn(`[meeting-coach] perfil: ${erroPerfil.message}`);
      const anfitriao = ((perfil as { full_name?: string | null } | null)?.full_name ?? "").trim() || "Vendedor";
      const prompt = montarPromptDoCoach({ playbook, anfitriao, conhecimento, anterior, transcricao });

      let parsed: Record<string, unknown> | null;
      try {
        const { texto } = await chamarIA({
          organizacao: { admin, orgId: sala.org_id },
          tarefa: "estruturado", maxTokens: 1500, system: prompt.system,
          messages: [{ role: "user", content: prompt.user }],
        });
        parsed = extrairJson(texto);
      } catch (e) {
        await liberar();
        console.error(`[meeting-coach] IA: ${e instanceof Error ? e.message : String(e)}`);
        return json({ error: "A IA não respondeu agora. Tente de novo em instantes." }, 502);
      }
      if (!parsed) { await liberar(); return json({ error: "A IA não devolveu a análise." }, 502); }

      const estado = { ...lerResultadoDoCoach(parsed, playbook, anterior), trechos_lidos: trechos.length, ultimo_ts: ultimoTs, analisando_em: null };
      // Grava só sobre a própria reserva e só com a sala ainda aberta.
      const { data: gravou, error: erroGravar } = await admin.from("meeting_rooms").update({ coach: estado, playbook_id: playbook.id, updated_at: new Date().toISOString() })
        .eq("id", sala.id).neq("status", "ended").eq("coach->>analisando_em", agora).select("id");
      if (erroGravar) throw new ErroDoServidor(`gravar coach: ${erroGravar.message}`);
      if (!gravou?.length) return json({ ok: true, pulado: "em_andamento", coach: anterior, aviso: "A reunião foi encerrada ou outra análise passou na frente." });
      return json({ ok: true, coach: estado, playbook: { id: playbook.id, name: playbook.name }, conhecimento_indisponivel: !!erroDocs });
    } catch (e) {
      await liberar();
      throw e;
    }
  } catch (e) {
    console.error(`[meeting-coach] ${e instanceof Error ? e.message : String(e)}`);
    return json({ error: "Não deu para analisar a reunião. Tente de novo." }, 500);
  }
});
