-- Run ONLY against a disposable empty local PostgreSQL database as a privileged test user.
\set ON_ERROR_STOP on
BEGIN;
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE TABLE public.results (id integer PRIMARY KEY, status text NOT NULL);
\ir ../../supabase/migrations/20261227000000_result_edit_revision.sql
INSERT INTO public.results (id, status, edit_revision) VALUES (1, 'draft', 999);
DO $$ BEGIN
  IF (SELECT edit_revision FROM public.results WHERE id=1) <> 1 THEN RAISE EXCEPTION 'insert revision not owned by database'; END IF;
END $$;
-- A different administrator publishes the result, advancing the revision.
UPDATE public.results SET status='published', edit_revision=999 WHERE id=1;
DO $$ DECLARE affected integer; BEGIN
  IF (SELECT edit_revision FROM public.results WHERE id=1) <> 2 THEN RAISE EXCEPTION 'update revision not owned by database'; END IF;
  UPDATE public.results SET status='draft' WHERE id=1 AND edit_revision=1;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 OR (SELECT status FROM public.results WHERE id=1) <> 'published' THEN RAISE EXCEPTION 'stale edit overwrote publication'; END IF;
  UPDATE public.results SET status='retracted' WHERE id=1 AND edit_revision=2;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 1 OR (SELECT edit_revision FROM public.results WHERE id=1) <> 3 THEN RAISE EXCEPTION 'fresh edit failed'; END IF;
END $$;
ROLLBACK;
