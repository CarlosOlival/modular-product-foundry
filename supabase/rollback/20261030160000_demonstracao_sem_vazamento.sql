-- Volta atrás de 20261030160000_demonstracao_sem_vazamento.sql: tira o filtro
-- de demonstração das funções e das regras da agenda (definições anteriores).
-- Antes: "Limpar dados de demonstração" na tela.

BEGIN;

CREATE OR REPLACE FUNCTION public.notify_stale_conversations()
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE r record; v_sent integer := 0;
BEGIN
  PERFORM public.exigir_chamada_do_servidor();
  FOR r IN
    SELECT c.id, c.org_id, c.channel, c.assigned_to, c.last_message_at,
           COALESCE(d.offline_timeout_minutes, m.offline_timeout_minutes, 30) AS limite
    FROM public.conversations c
    LEFT JOIN public.channel_distribution_configs d ON d.org_id = c.org_id AND d.channel = c.channel
    LEFT JOIN public.messaging_config m ON m.org_id = c.org_id
    WHERE c.status <> 'closed' AND c.last_message_at IS NOT NULL
      AND (SELECT cm.direction FROM public.conversation_messages cm WHERE cm.conversation_id = c.id ORDER BY cm.sent_at DESC LIMIT 1) = 'inbound'
      AND c.last_message_at < now() - make_interval(mins => COALESCE(d.offline_timeout_minutes, m.offline_timeout_minutes, 30))
  LOOP
    IF EXISTS (SELECT 1 FROM public.notifications n WHERE n.org_id = r.org_id AND n.type = 'conversa_sem_resposta' AND n.entity_id = r.id AND n.created_at > r.last_message_at) THEN CONTINUE; END IF;
    IF r.assigned_to IS NOT NULL THEN
      PERFORM public.create_notification(r.org_id, r.assigned_to, 'conversa_sem_resposta', 'Conversa sem resposta',
        format('Uma conversa em %s está sem resposta há mais de %s min.', r.channel, r.limite), 'conversation', r.id);
    ELSE
      PERFORM public.notify_org_admins(r.org_id, 'conversa_sem_resposta', 'Conversa sem resposta',
        format('Uma conversa em %s, sem agente, está parada há mais de %s min.', r.channel, r.limite), 'conversation', r.id);
    END IF;
    v_sent := v_sent + 1;
  END LOOP;
  RETURN v_sent;
END; $function$;

CREATE OR REPLACE FUNCTION public.notify_due_tasks()
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE r RECORD; v_total INTEGER := 0;
BEGIN
  FOR r IN
    SELECT a.id, a.org_id, a.user_id, a.title, a.due_date FROM activities a
    WHERE a.type = 'task' AND a.completed_at IS NULL AND a.user_id IS NOT NULL
      AND a.due_date BETWEEN now() AND now() + interval '24 hours'
      AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.entity_id = a.id AND n.type = 'tarefa_vencendo')
  LOOP
    PERFORM create_notification(r.org_id, r.user_id, 'tarefa_vencendo', 'Tarefa vence em breve',
      '"' || r.title || '" vence ' || to_char(r.due_date AT TIME ZONE 'America/Sao_Paulo', 'DD/MM "às" HH24:MI') || '.', 'activity', r.id);
    v_total := v_total + 1;
  END LOOP;
  RETURN v_total;
END;
$function$;

-- buscar_conhecimento: definição de 20261029120000_fecha_funcoes_para_visitante.sql
-- (sem os NOT is_demo). Precisa vir antes do rollback da 20261030150000, que
-- apaga a coluna is_demo que a versão nova lê.
CREATE OR REPLACE FUNCTION public.buscar_conhecimento(p_org uuid, p_consulta text, p_limite integer DEFAULT 6)
RETURNS TABLE(source_type text, source_id uuid, title text, content text, rank real)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_texto TEXT := left(coalesce(p_consulta, ''), 300);
  v_and TSQUERY;
  v_or TSQUERY;
BEGIN
  PERFORM public.exigir_servidor_ou_mesma_org(p_org);
  v_and := websearch_to_tsquery('portuguese', v_texto);
  SELECT to_tsquery('portuguese', string_agg(w, ' | '))
    INTO v_or
    FROM regexp_split_to_table(regexp_replace(v_texto, '[^[:alnum:][:space:]]', ' ', 'g'), '\s+') AS w
   WHERE length(w) > 2;
  IF v_or IS NULL THEN v_or := v_and; END IF;
  RETURN QUERY
  WITH fatos AS (
    SELECT 'fact'::TEXT, f.id, f.title, f.fact,
           (coalesce(ts_rank(f.fts, v_and), 0) * 3.0 + coalesce(ts_rank(f.fts, v_or), 0) * 1.5
            + word_similarity(v_texto, coalesce(f.title, '') || ' ' || coalesce(f.question, '') || ' ' || f.fact) * 1.5)::REAL
    FROM public.knowledge_facts f
    WHERE f.org_id = p_org AND f.status = 'confirmed' AND f.is_active
      AND f.valid_from <= now() AND (f.expires_at IS NULL OR f.expires_at > now())
      AND (f.fts @@ v_or OR word_similarity(v_texto, coalesce(f.title, '') || ' ' || coalesce(f.question, '') || ' ' || f.fact) > 0.3)
  ),
  chunks AS (
    SELECT 'chunk'::TEXT, c.id, d.title, c.content,
           (coalesce(ts_rank(c.fts, v_and), 0) * 2.0 + coalesce(ts_rank(c.fts, v_or), 0) + word_similarity(v_texto, c.content))::REAL
    FROM public.knowledge_chunks c
    JOIN public.knowledge_documents d ON d.id = c.document_id AND d.status = 'approved' AND d.is_active
    WHERE c.org_id = p_org AND (c.fts @@ v_or OR word_similarity(v_texto, c.content) > 0.3)
  ),
  faqs AS (
    SELECT 'faq'::TEXT, f.id, f.question, f.answer,
           (coalesce(ts_rank(f.fts, v_and), 0) * 2.5 + coalesce(ts_rank(f.fts, v_or), 0) * 1.2 + word_similarity(v_texto, f.question || ' ' || f.answer) * 1.2)::REAL
    FROM public.ai_knowledge_faqs f
    WHERE f.org_id = p_org AND (f.fts @@ v_or OR word_similarity(v_texto, f.question || ' ' || f.answer) > 0.3)
  ),
  objecoes AS (
    SELECT 'objection'::TEXT, o.id, o.objection, o.response,
           (coalesce(ts_rank(o.fts, v_and), 0) * 2.5 + coalesce(ts_rank(o.fts, v_or), 0) * 1.2 + word_similarity(v_texto, o.objection || ' ' || o.response) * 1.2)::REAL
    FROM public.ai_knowledge_objections o
    WHERE o.org_id = p_org AND (o.fts @@ v_or OR word_similarity(v_texto, o.objection || ' ' || o.response) > 0.3)
  )
  SELECT * FROM (
    SELECT * FROM fatos UNION ALL SELECT * FROM chunks UNION ALL SELECT * FROM faqs UNION ALL SELECT * FROM objecoes
  ) hits(source_type, source_id, title, content, rank)
  ORDER BY hits.rank DESC
  LIMIT least(greatest(coalesce(p_limite, 6), 1), 50);
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.buscar_conhecimento(uuid, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.buscar_conhecimento(uuid, text, integer) TO authenticated, service_role;

ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_sem_sobreposicao;
ALTER TABLE public.appointments ADD CONSTRAINT appointments_sem_sobreposicao
  EXCLUDE USING gist (owner_id WITH =, tstzrange(starts_at, ends_at) WITH &&)
  WHERE (status = ANY (ARRAY['scheduled'::text, 'confirmed'::text]) AND owner_id IS NOT NULL);
ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_sem_sobreposicao_org;
ALTER TABLE public.appointments ADD CONSTRAINT appointments_sem_sobreposicao_org
  EXCLUDE USING gist (org_id WITH =, tstzrange(starts_at, ends_at) WITH &&)
  WHERE (status = ANY (ARRAY['scheduled'::text, 'confirmed'::text]) AND owner_id IS NULL);

COMMIT;
