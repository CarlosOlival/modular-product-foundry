-- Volta atrás de 20261030150000_demonstracao_completa.sql.
-- Antes: "Limpar dados de demonstração" na tela, para não sobrar linha de
-- exemplo sem a marca.

BEGIN;

-- Tira a guarda dos gatilhos (a linha inteira que a migration inseriu).
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT pg_get_functiondef(p.oid) AS def, p.proname
      FROM pg_proc p
     WHERE p.pronamespace = 'public'::regnamespace
       AND p.prosrc LIKE '%IF (to_jsonb(NEW) ->> ''is_demo'') = ''true'' THEN RETURN NEW; END IF; -- linha de demonstração não dispara efeito%'
  LOOP
    EXECUTE replace(r.def, E'  IF (to_jsonb(NEW) ->> ''is_demo'') = ''true'' THEN RETURN NEW; END IF; -- linha de demonstração não dispara efeito\n', '');
  END LOOP;
END $$;

-- Etiqueta, reunião e ligação como eram.
CREATE OR REPLACE FUNCTION public.tg_enqueue_tag_added()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare v_org uuid;
begin
  select c.org_id into v_org from contacts c where c.id = new.contact_id;
  if v_org is null then return new; end if;
  perform enqueue_automations(v_org, 'tag_added', jsonb_build_object('contact_id', new.contact_id, 'tag_id', new.tag_id));
  return new;
exception when others then raise warning 'tg_enqueue_tag_added falhou: %', sqlerrm; return new;
end; $function$;

CREATE OR REPLACE FUNCTION public.tg_appointment_activity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_titulo TEXT; v_id UUID;
BEGIN
  NEW.updated_at := now();
  v_titulo := CASE NEW.status WHEN 'cancelled' THEN 'Reunião cancelada: ' || NEW.title WHEN 'no_show' THEN 'Não compareceu: ' || NEW.title WHEN 'completed' THEN 'Reunião realizada: ' || NEW.title ELSE 'Reunião: ' || NEW.title END;
  IF TG_OP = 'INSERT' OR NEW.activity_id IS NULL THEN
    INSERT INTO public.activities (org_id, type, title, body, contact_id, deal_id, user_id, due_date, completed_at)
    VALUES (NEW.org_id, 'meeting', v_titulo, NEW.description, NEW.contact_id, NEW.deal_id, NEW.owner_id, NEW.starts_at, CASE WHEN NEW.status IN ('completed', 'no_show', 'cancelled') THEN now() ELSE NULL END)
    RETURNING id INTO v_id;
    NEW.activity_id := v_id;
  ELSE
    UPDATE public.activities SET title = v_titulo, body = NEW.description, contact_id = NEW.contact_id, deal_id = NEW.deal_id, user_id = NEW.owner_id, due_date = NEW.starts_at,
      completed_at = CASE WHEN NEW.status IN ('completed', 'no_show', 'cancelled') THEN coalesce(completed_at, now()) ELSE NULL END
    WHERE id = NEW.activity_id;
  END IF;
  RETURN NEW;
END; $function$;

CREATE OR REPLACE FUNCTION public.tg_call_activity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_id UUID; v_titulo TEXT;
BEGIN
  NEW.updated_at := now();
  IF NEW.status IN ('completed', 'busy', 'failed', 'no_answer', 'canceled') AND NEW.activity_id IS NULL AND NEW.contact_id IS NOT NULL THEN
    v_titulo := CASE NEW.direction WHEN 'inbound' THEN 'Ligação recebida' ELSE 'Ligação feita pela IA' END
      || CASE NEW.status WHEN 'completed' THEN '' WHEN 'no_answer' THEN ' (não atendeu)' WHEN 'busy' THEN ' (ocupado)' ELSE ' (' || NEW.status || ')' END;
    INSERT INTO public.activities (org_id, type, title, body, contact_id, deal_id, user_id, due_date, completed_at)
    VALUES (NEW.org_id, 'call', v_titulo, NEW.summary, NEW.contact_id, NEW.deal_id, NEW.created_by, coalesce(NEW.started_at, NEW.created_at), now())
    RETURNING id INTO v_id;
    NEW.activity_id := v_id;
  ELSIF NEW.activity_id IS NOT NULL AND NEW.summary IS DISTINCT FROM OLD.summary THEN
    UPDATE public.activities SET body = NEW.summary WHERE id = NEW.activity_id;
  END IF;
  RETURN NEW;
END; $function$;

-- A coluna só sai depois de apagar as linhas de demonstração.
DO $$
DECLARE v_tabela text;
BEGIN
  FOREACH v_tabela IN ARRAY ARRAY[
    'channel_accounts', 'appointments', 'campaigns', 'campaign_recipients', 'calls',
    'voice_campaigns', 'knowledge_facts', 'ai_knowledge_faqs', 'ai_knowledge_objections',
    'unanswered_questions', 'ai_source_profiles', 'capture_forms', 'email_templates',
    'email_sequences', 'email_sequence_steps', 'tags', 'contact_groups',
    'lead_scoring_rules', 'notifications', 'meeting_rooms', 'meeting_transcripts',
    'whatsapp_template_drafts', 'automation_logs'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I DROP COLUMN IF EXISTS is_demo', v_tabela);
  END LOOP;
END $$;

COMMIT;
