-- Volta da migration 20261029120000_fecha_funcoes_para_visitante.sql.
-- Estado do banco naueuuikjvqwvwcbeedx em 29/10/2026 antes da migration (gerado a partir do ACL e do pg_policies).
-- Só rodar se a migration quebrar algo; reabre as funções para visitante.

BEGIN;
GRANT EXECUTE ON FUNCTION public.adjust_product_stock() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apagar_segredo_conexao_crm() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assign_default_org() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.buscar_conhecimento(uuid,text,integer) TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.capture_nps_response() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.carteira_restrita() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.channel_accounts_estado_so_servidor() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_email_domain() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consumir_cota_api(uuid,integer) TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consumir_cota_assistente(integer) TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.conta_canal_config_mesma_org() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.conversa_conta_mesma_org() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.criar_chave_api(text,text[],integer) TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.criar_chave_webhook(text) TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.current_org_id() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.definir_conta_de_notificacoes(uuid) TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.desfazer_importacao(uuid) TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_webhook_event(uuid,text,jsonb) TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_auth_trigger() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.erp_on_activity_created() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.erp_on_contact_change() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.erp_on_deal_status() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.executar_dispatcher_agora(text) TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_handle_new_user_def() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gravar_documento_conhecimento(uuid,text,text,text,text,text,text,text,jsonb,text,text[]) TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid,app_role) TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.incrementar_campanha_voz(uuid,text,integer) TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.move_deal_on_reply() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.negocio_herda_atendente() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notify_agent_at_capacity() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notify_due_tasks() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notify_unassigned_conversation() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.org_admin(uuid) TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pode_ligar(uuid,uuid,uuid,boolean) TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prevent_profile_privilege_escalation() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.profiles_manager_so_admin() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_conversation_resolution() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_first_response() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_envio_formulario(uuid) TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.schedule_stage_message() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.seed_default_pipeline() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.seed_default_scoring_rules() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.semear_biblioteca_modelos() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sincronizar_conta_evolution() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sincronizar_conta_meta() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tg_appointment_activity() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tg_appointment_eventos() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tg_call_activity() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tg_enqueue_contact_created() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tg_enqueue_deal_stage_changed() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tg_enqueue_message_received() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tg_enqueue_tag_added() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tg_etapa_com_negocio() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tg_import_concluida() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tg_log_deal_change() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tg_notify_contact_assigned() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tg_notify_conversation_assigned() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tg_notify_deal_assigned() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tg_notify_deal_status() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tg_notify_human_takeover() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tg_notify_new_lead() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tg_notify_task_assigned() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.user_belongs_to_org(uuid) TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ve_contato(uuid) TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ve_conversa(uuid) TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ve_negocio(uuid) TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.webhook_on_activity() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.webhook_on_contact() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.webhook_on_conversation() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.webhook_on_deal() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.webhook_on_deal_assigned() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.webhook_on_message() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.webhook_on_nps() TO PUBLIC, anon, authenticated;
ALTER POLICY "Admins manage roles" ON public.user_roles TO public;
ALTER POLICY "Admins read all profiles" ON public.profiles TO public;
ALTER POLICY "Admins read config" ON public.project_config TO public;
ALTER POLICY "Admins update config" ON public.project_config TO public;
ALTER POLICY "Users manage own keys" ON public.api_keys_registry TO public;
ALTER POLICY "Users manage own onboarding" ON public.onboarding_progress TO public;
ALTER POLICY "Users read own profile" ON public.profiles TO public;
ALTER POLICY "Users read own role" ON public.user_roles TO public;
ALTER POLICY "agent_action_runs_read" ON public.agent_action_runs TO public;
ALTER POLICY "ai_source_profiles_org" ON public.ai_source_profiles TO public;
ALTER POLICY "api_keys_admin_update" ON public.api_keys TO public;
ALTER POLICY "api_keys_org_read" ON public.api_keys TO public;
ALTER POLICY "api_request_logs_org_read" ON public.api_request_logs TO public;
ALTER POLICY "appointments_org" ON public.appointments TO public;
ALTER POLICY "calendar_integrations_own" ON public.calendar_integrations TO public;
ALTER POLICY "calendar_integrations_read" ON public.calendar_integrations TO public;
ALTER POLICY "calls_org" ON public.calls TO public;
ALTER POLICY "contact_merges_org" ON public.contact_merges TO public;
ALTER POLICY "crm_connections_admin_delete" ON public.crm_connections TO public;
ALTER POLICY "crm_connections_admin_insert" ON public.crm_connections TO public;
ALTER POLICY "crm_connections_admin_update" ON public.crm_connections TO public;
ALTER POLICY "crm_connections_read" ON public.crm_connections TO public;
ALTER POLICY "erp_config_admin" ON public.erp_integration_configs TO public;
ALTER POLICY "erp_logs_admin" ON public.erp_webhook_logs TO public;
ALTER POLICY "import_rows_org" ON public.import_rows TO public;
ALTER POLICY "imports_admin" ON public.conversation_imports TO public;
ALTER POLICY "knowledge_chunks_org" ON public.knowledge_chunks TO public;
ALTER POLICY "notification_deliveries_own" ON public.notification_deliveries TO public;
ALTER POLICY "notification_templates_org" ON public.notification_templates TO public;
ALTER POLICY "nps_configs_org" ON public.nps_configs TO public;
ALTER POLICY "nps_responses_org" ON public.nps_responses TO public;
ALTER POLICY "phone_numbers_admin" ON public.phone_numbers TO public;
ALTER POLICY "phone_numbers_read" ON public.phone_numbers TO public;
ALTER POLICY "quick_replies_org" ON public.quick_replies TO public;
ALTER POLICY "sandbox_captures_admin_delete" ON public.integration_sandbox_captures TO public;
ALTER POLICY "sandbox_captures_admin_select" ON public.integration_sandbox_captures TO public;
ALTER POLICY "sandbox_sessions_admin" ON public.integration_sandbox_sessions TO public;
ALTER POLICY "scheduled_messages_org" ON public.scheduled_messages TO public;
ALTER POLICY "scheduling_policies_admin" ON public.scheduling_policies TO public;
ALTER POLICY "scheduling_policies_read" ON public.scheduling_policies TO public;
ALTER POLICY "sla_configs_org" ON public.sla_configs TO public;
ALTER POLICY "voice_agents_admin" ON public.voice_agents TO public;
ALTER POLICY "voice_agents_read" ON public.voice_agents TO public;
ALTER POLICY "webhook_deliveries_admin_delete" ON public.webhook_deliveries TO public;
ALTER POLICY "webhook_deliveries_admin_select" ON public.webhook_deliveries TO public;
ALTER POLICY "webhook_endpoints_admin" ON public.webhook_endpoints TO public;
ALTER POLICY "webhook_inbound_logs_admin_delete" ON public.webhook_inbound_logs TO public;
ALTER POLICY "webhook_inbound_logs_admin_select" ON public.webhook_inbound_logs TO public;
ALTER POLICY "webhook_keys_admin_delete" ON public.webhook_inbound_keys TO public;
ALTER POLICY "webhook_keys_admin_select" ON public.webhook_inbound_keys TO public;
ALTER POLICY "webhook_keys_admin_update" ON public.webhook_inbound_keys TO public;
ALTER POLICY "whatsapp_template_drafts_org" ON public.whatsapp_template_drafts TO public;
CREATE OR REPLACE FUNCTION public.enqueue_webhook_event(p_org uuid, p_event text, p_data jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_event_id uuid := gen_random_uuid();
BEGIN
  IF p_org IS NULL THEN
    RETURN;
  END IF;
  INSERT INTO webhook_deliveries (org_id, endpoint_id, event_id, event, payload)
  SELECT e.org_id, e.id, v_event_id, p_event,
         jsonb_build_object(
           'id', v_event_id, 'event', p_event, 'org_id', p_org,
           'occurred_at', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
           'source', 'flowcrm', 'data', p_data)
    FROM webhook_endpoints e
   WHERE e.org_id = p_org AND e.is_active AND (p_event = ANY (e.events) OR '*' = ANY (e.events));
END;
$function$;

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
  IF auth.uid() IS NOT NULL AND p_org IS DISTINCT FROM public.current_org_id() THEN
    RAISE EXCEPTION 'Sem permissão para buscar nesta organização' USING ERRCODE = '42501';
  END IF;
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

COMMIT;
