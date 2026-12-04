// Manda um grupo de contatos do CRM para o Disparo WhatsApp (API oficial), que
// o recebe como lista de uma campanha. Quem chama: membro aprovado. O grupo é
// resolvido AQUI, com a SESSÃO de quem chama (RLS vale: vendedor só manda a
// própria carteira), em páginas de 1000, para não depender do que o navegador
// carregou. A URL e a chave do Disparo vêm do Vault da organização e nunca
// voltam ao navegador. As respostas do cliente seguem entrando pelo
// message.received de sempre.
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { usuarioAprovado } from "../_shared/usuario.ts";
import { UUID_VALIDO } from "../_shared/entradaPessoa.ts";
import {
  chaveDaLista, type ContatoDoCrm, contatoAtendeCriterios, type CriteriosDoGrupo, MAXIMO_DE_CONTATOS, MAXIMO_DO_CORPO_DE_ERRO,
  montarListaParaDisparo, PAGINA, SERVICO_DISPARO_CHAVE, SERVICO_DISPARO_URL, TEMPO_LIMITE_MS,
} from "../_shared/disparo.ts";
import { urlPublicaHttps } from "../_shared/urlPublica.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const mascarar = (texto: string, chave: string) => (chave ? texto.replaceAll(chave, "***") : texto);

const SELECAO = "id, first_name, last_name, whatsapp_phone, phone, status, lead_score, updated_at, contact_tags(tag_id, tags(name))";

type Linha = {
  id: string; first_name: string; last_name: string | null; whatsapp_phone: string | null; phone: string | null;
  status: string | null; lead_score: number | null; updated_at: string | null;
  contact_tags: { tag_id: string; tags: { name: string } | null }[] | null;
};

function paraContato(c: Linha): ContatoDoCrm {
  const tags = c.contact_tags ?? [];
  return {
    id: c.id, first_name: c.first_name, last_name: c.last_name, whatsapp_phone: c.whatsapp_phone, phone: c.phone,
    status: c.status, lead_score: c.lead_score, updated_at: c.updated_at,
    tagIds: tags.map((t) => t.tag_id),
    tags: tags.map((t) => t.tags?.name).filter((n): n is string => !!n),
  };
}

/** Lê páginas até acabar; o limite protege de grupo gigante por engano. */
async function lerContatosDoGrupo(sessao: SupabaseClient, grupo: { id: string; type: string; criteria: unknown }): Promise<ContatoDoCrm[] | { erro: string }> {
  const criterios = (grupo.criteria && typeof grupo.criteria === "object" ? grupo.criteria : {}) as CriteriosDoGrupo;
  const resultado: ContatoDoCrm[] = [];
  for (let de = 0; de < MAXIMO_DE_CONTATOS * 2; de += PAGINA) {
    let consulta = sessao.from("contacts").select(grupo.type === "fixed" ? `${SELECAO}, contact_group_members!inner(group_id)` : SELECAO)
      .is("merged_into_id", null).order("created_at").range(de, de + PAGINA - 1);
    if (grupo.type === "fixed") consulta = consulta.eq("contact_group_members.group_id", grupo.id);
    const { data, error } = await consulta;
    if (error) return { erro: error.message };
    const pagina = (data ?? []) as unknown as Linha[];
    for (const linha of pagina) {
      const c = paraContato(linha);
      if (grupo.type === "fixed" || contatoAtendeCriterios(c, criterios)) resultado.push(c);
    }
    if (pagina.length < PAGINA) break;
  }
  return resultado;
}

/** Corpo de erro do destino só até um teto, para o log; o de sucesso é descartado. */
async function corpoCurto(resposta: Response): Promise<string> {
  const leitor = resposta.body?.getReader();
  if (!leitor) return "";
  const partes: Uint8Array[] = [];
  let total = 0;
  while (total < MAXIMO_DO_CORPO_DE_ERRO) {
    const { value, done } = await leitor.read();
    if (done || !value) break;
    partes.push(value);
    total += value.byteLength;
  }
  await leitor.cancel().catch(() => {});
  return new TextDecoder().decode(new Uint8Array(partes.flatMap((p) => [...p]))).slice(0, MAXIMO_DO_CORPO_DE_ERRO);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const acesso = await usuarioAprovado(req, admin);
  if (!acesso.ok) return json({ error: acesso.erro }, acesso.status);
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return json({ error: "Não autorizado" }, 401);

  const corpo = await req.json().catch(() => ({})) as { group_id?: unknown; list_name?: unknown };
  const groupId = typeof corpo.group_id === "string" && UUID_VALIDO.test(corpo.group_id) ? corpo.group_id : null;
  if (!groupId) return json({ error: "Informe group_id." }, 400);
  const nomePedido = typeof corpo.list_name === "string" ? corpo.list_name.trim().slice(0, 120) : "";

  const [urlRes, chaveRes] = await Promise.all([
    admin.rpc("get_org_api_key", { _org_id: acesso.orgId, _service: SERVICO_DISPARO_URL }),
    admin.rpc("get_org_api_key", { _org_id: acesso.orgId, _service: SERVICO_DISPARO_CHAVE }),
  ]);
  const destino = urlPublicaHttps(urlRes.data as string | null);
  const chave = typeof chaveRes.data === "string" ? chaveRes.data.trim() : "";
  if (!destino || !chave) {
    return json({ error: "Disparo não configurado. Em Configurações > Integrações, preencha a URL do endpoint e a chave do Disparo." }, 400);
  }

  // Com a sessão de quem chama: grupo e contatos passam pela RLS (organização e carteira).
  const sessao = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false },
  });
  const { data: grupo } = await sessao.from("contact_groups").select("id, name, type, criteria").eq("id", groupId).maybeSingle();
  if (!grupo) return json({ error: "Grupo não encontrado." }, 404);

  const lidos = await lerContatosDoGrupo(sessao, grupo as { id: string; type: string; criteria: unknown });
  if ("erro" in lidos) {
    console.error(`[enviar-para-disparo] contatos do grupo ${groupId}: ${lidos.erro}`);
    return json({ error: "Não deu para ler os contatos do grupo." }, 500);
  }
  if (lidos.length === 0) return json({ error: "O grupo não tem contato para enviar (ou nenhum está na sua carteira)." }, 400);
  if (lidos.length > MAXIMO_DE_CONTATOS) return json({ error: `O grupo tem ${lidos.length} contatos; envie até ${MAXIMO_DE_CONTATOS} por vez dividindo o grupo.` }, 400);

  const montada = montarListaParaDisparo(nomePedido || (grupo.name as string), lidos);
  if (montada.lista.contacts.length === 0) return json({ error: "Nenhum contato do grupo tem telefone." }, 422);

  let resposta: Response;
  try {
    resposta = await fetch(destino, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${chave}`, "Idempotency-Key": await chaveDaLista(groupId, montada.lista) },
      body: JSON.stringify(montada.lista),
      redirect: "error",
      signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
    });
  } catch (e) {
    console.error(`[enviar-para-disparo] falha ao chamar o Disparo: ${mascarar(e instanceof Error ? e.message : String(e), chave)}`);
    return json({ error: "Lista não enviada: o Disparo não respondeu. Confira a URL em Configurações > Integrações e tente de novo." }, 502);
  }
  if (!resposta.ok) {
    const texto = await corpoCurto(resposta);
    console.error(`[enviar-para-disparo] Disparo respondeu ${resposta.status}: ${mascarar(texto, chave)}`);
    const dica = resposta.status === 401 || resposta.status === 403 ? "A chave do Disparo foi recusada." : "O Disparo recusou a lista.";
    return json({ error: `Lista não enviada. ${dica}` }, 502);
  }
  await resposta.body?.cancel().catch(() => {});

  return json({
    ok: true,
    enviados: montada.lista.contacts.length,
    sem_telefone: montada.semTelefone,
    repetidos: montada.repetidos,
    lidos: lidos.length,
  });
});
