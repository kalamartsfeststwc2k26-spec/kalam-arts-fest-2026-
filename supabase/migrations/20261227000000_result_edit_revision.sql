-- REVIEW / TEST BEFORE DEPLOYMENT: optimistic concurrency for result edits.
-- The database owns this value, including when a client supplies a value.
ALTER TABLE public.results ADD COLUMN edit_revision bigint NOT NULL DEFAULT 1;

CREATE FUNCTION public.advance_result_edit_revision() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.edit_revision := 1;
  ELSE
    NEW.edit_revision := OLD.edit_revision + 1;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER results_edit_revision
BEFORE INSERT OR UPDATE ON public.results
FOR EACH ROW EXECUTE FUNCTION public.advance_result_edit_revision();
REVOKE ALL ON FUNCTION public.advance_result_edit_revision() FROM PUBLIC, anon, authenticated;
