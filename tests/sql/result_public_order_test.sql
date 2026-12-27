-- Disposable local PostgreSQL only; models the required Supabase interfaces.
\set ON_ERROR_STOP on
BEGIN;
CREATE ROLE anon; CREATE ROLE authenticated;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '00000000-0000-0000-0000-000000000001'::uuid $$;
CREATE FUNCTION public.is_super_admin() RETURNS boolean LANGUAGE sql AS $$ SELECT coalesce(current_setting('test.super',true),'false')='true' $$;
CREATE TABLE public.profiles(id uuid PRIMARY KEY,role text,active boolean);
INSERT INTO public.profiles VALUES ('00000000-0000-0000-0000-000000000001','super_admin',true);
CREATE TABLE public.events(id uuid PRIMARY KEY, is_published boolean NOT NULL);
CREATE TABLE public.results(id uuid PRIMARY KEY,event_id uuid REFERENCES public.events(id),status text NOT NULL,published_at timestamptz, points int);
CREATE TABLE public.admin_audit_log(actor_id uuid, action text, entity_table text, before_data jsonb, after_data jsonb);
CREATE VIEW public.public_published_results AS SELECT r.* FROM public.results r JOIN public.events e ON e.id=r.event_id WHERE r.status='published' AND r.published_at IS NOT NULL AND e.is_published;
\ir ../../supabase/migrations/20261227000000_result_edit_revision.sql
CREATE FUNCTION public.publish_selected_draft_results(ids uuid[]) RETURNS integer LANGUAGE plpgsql AS $$ DECLARE n int; BEGIN
 IF public.is_super_admin() IS NOT TRUE THEN RAISE EXCEPTION 'denied'; END IF;
 UPDATE public.results SET status='published', published_at=statement_timestamp() WHERE id=ANY(ids) AND status='draft';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>cardinality(ids) THEN RAISE EXCEPTION 'stale'; END IF; RETURN n;
END $$;
\ir ../../supabase/migrations/20261227000001_result_preview_public_order.sql
INSERT INTO public.events VALUES ('10000000-0000-0000-0000-000000000001',true),('10000000-0000-0000-0000-000000000002',true);
INSERT INTO public.results(id,event_id,status,published_at,points) VALUES
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','published',now(),4),
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','draft',null,7),
 ('20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000002','draft',null,2);
SELECT set_config('test.super','true',true);
DO $$ DECLARE ids uuid[]:=ARRAY['20000000-0000-0000-0000-000000000002'::uuid]; groups jsonb:='[{"event_id":"10000000-0000-0000-0000-000000000002","result_ids":["20000000-0000-0000-0000-000000000002"]},{"event_id":"10000000-0000-0000-0000-000000000001","result_ids":["20000000-0000-0000-0000-000000000001"]}]'; versions jsonb:='[{"id":"20000000-0000-0000-0000-000000000001","revision":1},{"id":"20000000-0000-0000-0000-000000000002","revision":1}]'; n int; BEGIN
 BEGIN PERFORM public.publish_preview_with_order(ids,groups,'[{"id":"20000000-0000-0000-0000-000000000001","revision":1},{"id":"20000000-0000-0000-0000-000000000002","revision":99}]'); RAISE EXCEPTION 'stale accepted'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 IF (SELECT status FROM public.results WHERE id=ids[1]) <> 'draft' THEN RAISE EXCEPTION 'failed preview published'; END IF;
 BEGIN PERFORM public.publish_preview_with_order(ids,'[{"event_id":"10000000-0000-0000-0000-000000000001","result_ids":["20000000-0000-0000-0000-000000000002","20000000-0000-0000-0000-000000000001"]}]',versions); RAISE EXCEPTION 'wrong event accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 PERFORM set_config('test.super','false',true);
 BEGIN PERFORM public.publish_preview_with_order(ids,groups,versions); RAISE EXCEPTION 'unauthorized accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('test.super','true',true);
 n:=public.publish_preview_with_order(ids,groups,versions);
 IF n<>1 OR (SELECT status FROM public.results WHERE id=ids[1])<>'published' OR (SELECT event_order FROM public.public_result_display_order WHERE result_id=ids[1])<>1 OR (SELECT count(*) FROM public.admin_audit_log)<>1 THEN RAISE EXCEPTION 'publish or order failed'; END IF;
 IF (SELECT count(*) FROM public.public_result_display_order WHERE result_id='20000000-0000-0000-0000-000000000003')<>0 THEN RAISE EXCEPTION 'draft leaked in public order view'; END IF;
 IF (SELECT points FROM public.results WHERE id=ids[1])<>7 THEN RAISE EXCEPTION 'points changed'; END IF;
END $$;
DO $$ BEGIN
 IF has_table_privilege('anon','public.result_display_item_order','select') OR has_table_privilege('authenticated','public.result_display_event_order','select') THEN RAISE EXCEPTION 'private order metadata exposed'; END IF;
 IF NOT has_table_privilege('anon','public.public_result_display_order','select') THEN RAISE EXCEPTION 'public view unavailable'; END IF;
 IF has_function_privilege('anon','public.publish_preview_with_order(uuid[],jsonb,jsonb)','execute') THEN RAISE EXCEPTION 'anon can publish'; END IF;
END $$;
CREATE FUNCTION public.fail_test_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test audit failure'; END $$;
CREATE TRIGGER test_fail_audit BEFORE INSERT ON public.admin_audit_log FOR EACH ROW EXECUTE FUNCTION public.fail_test_audit();
DO $$ DECLARE ids uuid[]:=ARRAY['20000000-0000-0000-0000-000000000003'::uuid]; groups jsonb:='[{"event_id":"10000000-0000-0000-0000-000000000002","result_ids":["20000000-0000-0000-0000-000000000003","20000000-0000-0000-0000-000000000002"]},{"event_id":"10000000-0000-0000-0000-000000000001","result_ids":["20000000-0000-0000-0000-000000000001"]}]'; versions jsonb:='[{"id":"20000000-0000-0000-0000-000000000001","revision":1},{"id":"20000000-0000-0000-0000-000000000002","revision":2},{"id":"20000000-0000-0000-0000-000000000003","revision":1}]'; BEGIN
 BEGIN PERFORM public.publish_preview_with_order(ids,groups,versions); RAISE EXCEPTION 'failure not propagated'; EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'test audit failure' THEN RAISE; END IF; END;
 IF (SELECT status FROM public.results WHERE id=ids[1])<>'draft' THEN RAISE EXCEPTION 'audit failure did not roll back publication'; END IF;
 IF (SELECT item_order FROM public.public_result_display_order WHERE result_id='20000000-0000-0000-0000-000000000002')<>1 THEN RAISE EXCEPTION 'audit failure did not roll back order'; END IF;
END $$;
SET LOCAL ROLE anon;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.public_result_display_order)<>2 THEN RAISE EXCEPTION 'public results view incorrect'; END IF;
 BEGIN PERFORM 1 FROM public.result_display_item_order; RAISE EXCEPTION 'private order table exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
ROLLBACK;
