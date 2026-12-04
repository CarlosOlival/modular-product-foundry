-- Volta atrás de 20261030170000_demonstracao_nas_telas.sql: tira o estado
-- 'demonstracao' de contas_de_canal e o filtro de pick_lead_scoring_rule.

BEGIN;

CREATE OR REPLACE FUNCTION public.contas_de_canal()
 RETURNS TABLE(id uuid, provider messaging_provider, channel text, label text, role text, ai_enabled boolean, ai_instruction text, ai_funnel_mode text, notifications_default boolean, is_active boolean, created_at timestamp with time zone, evolution_config_id uuid, meta_config_id uuid, zernio_account_id text, estado text, detalhe text, provider_status text, provider_status_detail text, provider_checked_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT ca.id, ca.provider, ca.channel, ca.label, ca.role, ca.ai_enabled, ca.ai_instruction, ca.ai_funnel_mode,
    ca.notifications_default, ca.is_active, ca.created_at, ca.evolution_config_id, ca.meta_config_id, ca.zernio_account_id,
    CASE WHEN NOT ca.is_active THEN 'desligada'
      WHEN ca.provider_status = 'desconectada' THEN 'desconectada'
      WHEN ca.provider = 'evolution' THEN CASE e.status WHEN 'connected' THEN 'conectada' WHEN 'disconnected' THEN 'desconectada' ELSE 'aguardando' END
      WHEN ca.provider = 'meta_official' THEN CASE WHEN m.webhook_verified AND m.is_active THEN 'conectada' ELSE 'aguardando' END
      ELSE CASE WHEN z.status IN ('connected', 'active') THEN 'conectada' ELSE 'aguardando' END END AS estado,
    CASE ca.provider WHEN 'evolution' THEN COALESCE(NULLIF(e.phone_number, ''), e.instance_name)
      WHEN 'meta_official' THEN COALESCE(NULLIF(m.phone_number, ''), m.phone_number_id)
      ELSE COALESCE(ca.zernio_account_id, z.profile_id) END AS detalhe,
    ca.provider_status, ca.provider_status_detail, ca.provider_checked_at
  FROM public.channel_accounts ca
  LEFT JOIN public.evolution_configs e ON e.id = ca.evolution_config_id
  LEFT JOIN public.meta_configs m ON m.id = ca.meta_config_id
  LEFT JOIN public.zernio_configs z ON z.org_id = ca.org_id AND ca.provider = 'zernio'
  WHERE ca.org_id = public.current_org_id()
  ORDER BY ca.created_at DESC;
$function$;

CREATE OR REPLACE FUNCTION public.pick_lead_scoring_rule(p_org uuid, p_event text, p_channel text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_points integer;
BEGIN
  PERFORM public.exigir_servidor_ou_mesma_org(p_org);
  SELECT r.points INTO v_points FROM public.lead_scoring_rules r
  WHERE r.org_id = p_org AND r.event_type = p_event AND r.is_active AND (r.channel IS NULL OR r.channel = p_channel)
  ORDER BY (r.channel IS NULL), r.created_at DESC LIMIT 1;
  RETURN v_points;
END; $function$;

COMMIT;
