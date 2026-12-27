-- REQUIRES 20261227000000_result_edit_revision.sql. Review and test before deployment.
-- Order metadata is private; the public view exposes it only for published results.
CREATE TABLE public.result_display_event_order (
  event_id uuid PRIMARY KEY REFERENCES public.events(id) ON DELETE CASCADE,
  sort_order integer NOT NULL CHECK (sort_order > 0)
);
CREATE TABLE public.result_display_item_order (
  result_id uuid PRIMARY KEY REFERENCES public.results(id) ON DELETE CASCADE,
  sort_order integer NOT NULL CHECK (sort_order > 0)
);
ALTER TABLE public.result_display_event_order ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.result_display_item_order ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.result_display_event_order, public.result_display_item_order FROM PUBLIC, anon, authenticated;

CREATE VIEW public.public_result_display_order WITH (security_barrier = true) AS
SELECT r.id AS result_id, r.event_id, g.sort_order AS event_order, i.sort_order AS item_order
FROM public.public_published_results r
LEFT JOIN public.result_display_event_order g ON g.event_id = r.event_id
LEFT JOIN public.result_display_item_order i ON i.result_id = r.id;
REVOKE ALL ON public.public_result_display_order FROM PUBLIC;
GRANT SELECT ON public.public_result_display_order TO anon, authenticated;

-- p_groups is a complete array of {event_id, result_ids}; p_versions is the
-- complete array of {id, revision} last reviewed in the preview. Both the
-- publication and the display order commit together, or neither does.
CREATE FUNCTION public.publish_preview_with_order(p_ids uuid[], p_groups jsonb, p_versions jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE n integer; order_count integer; expected_count integer; before_order jsonb;
BEGIN
  -- Keep the caller's active role stable until publication completes.
  PERFORM 1 FROM public.profiles WHERE id = auth.uid() AND role = 'super_admin' AND active FOR SHARE;
  IF NOT FOUND OR public.is_super_admin() IS NOT TRUE THEN
    RAISE EXCEPTION 'Only an active Super Admin can publish results.' USING ERRCODE = '42501';
  END IF;
  IF COALESCE(cardinality(p_ids),0) NOT BETWEEN 1 AND 500 OR array_position(p_ids,NULL) IS NOT NULL
     OR (SELECT count(DISTINCT x) FROM unnest(p_ids) x) <> cardinality(p_ids) THEN
    RAISE EXCEPTION 'Select between 1 and 500 distinct drafts.' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(p_groups) IS DISTINCT FROM 'array' OR jsonb_typeof(p_versions) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_groups) NOT BETWEEN 1 AND 10000
     OR jsonb_array_length(p_versions) NOT BETWEEN 1 AND 10000 THEN
    RAISE EXCEPTION 'Invalid preview order.' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_groups) g WHERE jsonb_typeof(g) <> 'object' OR jsonb_typeof(g->'result_ids') IS DISTINCT FROM 'array' OR jsonb_array_length(g->'result_ids') = 0 OR g->>'event_id' IS NULL) THEN
    RAISE EXCEPTION 'Invalid preview groups.' USING ERRCODE = '22023';
  END IF;
  -- Keep a stable results/events set while validating and publishing. These table
  -- locks are short-lived, but can briefly delay concurrent administrative writes.
  LOCK TABLE public.events IN SHARE MODE;
  LOCK TABLE public.results IN SHARE ROW EXCLUSIVE MODE;
  IF (SELECT count(*) FROM public.results r JOIN public.events e ON e.id=r.event_id
      WHERE r.id=ANY(p_ids) AND r.status='draft' AND e.is_published) <> cardinality(p_ids) THEN
    RAISE EXCEPTION 'Selected drafts or programmes changed. Refresh and review.' USING ERRCODE = '23514';
  END IF;
  SELECT count(*) INTO expected_count FROM public.results r JOIN public.events e ON e.id=r.event_id
    WHERE e.is_published AND ((r.status='published' AND r.published_at IS NOT NULL) OR r.id=ANY(p_ids));
  IF expected_count <> jsonb_array_length(p_versions)
     OR (SELECT count(DISTINCT x.id) FROM jsonb_to_recordset(p_versions) AS x(id uuid, revision bigint)) <> expected_count
     OR EXISTS (
       SELECT 1 FROM public.results r JOIN public.events e ON e.id=r.event_id
       LEFT JOIN jsonb_to_recordset(p_versions) AS x(id uuid, revision bigint) ON x.id=r.id
       WHERE e.is_published AND ((r.status='published' AND r.published_at IS NOT NULL) OR r.id=ANY(p_ids))
       AND (x.id IS NULL OR x.revision IS DISTINCT FROM r.edit_revision)
     ) THEN
    RAISE EXCEPTION 'Results changed since preview. Refresh and review.' USING ERRCODE = '40001';
  END IF;
  IF (SELECT count(DISTINCT (g->>'event_id')::uuid) FROM jsonb_array_elements(p_groups) g) <> jsonb_array_length(p_groups) THEN
    RAISE EXCEPTION 'Duplicate programme in preview.' USING ERRCODE = '22023';
  END IF;
  WITH items AS (SELECT (g->>'event_id')::uuid AS event_id, item::uuid AS result_id
                 FROM jsonb_array_elements(p_groups) g CROSS JOIN LATERAL jsonb_array_elements_text(g->'result_ids') item)
  SELECT count(*) INTO order_count FROM items;
  IF order_count <> expected_count OR
     (SELECT count(DISTINCT item::uuid) FROM jsonb_array_elements(p_groups) g CROSS JOIN LATERAL jsonb_array_elements_text(g->'result_ids') item) <> expected_count OR
     EXISTS (SELECT 1 FROM jsonb_array_elements(p_groups) g CROSS JOIN LATERAL jsonb_array_elements_text(g->'result_ids') item
       LEFT JOIN public.results r ON r.id=item::uuid JOIN public.events e ON e.id=(g->>'event_id')::uuid
       WHERE r.id IS NULL OR r.event_id IS DISTINCT FROM e.id OR NOT e.is_published OR NOT ((r.status='published' AND r.published_at IS NOT NULL) OR r.id=ANY(p_ids))) OR
     EXISTS (SELECT 1 FROM jsonb_array_elements(p_groups) g LEFT JOIN public.events e ON e.id=(g->>'event_id')::uuid WHERE e.id IS NULL) THEN
    RAISE EXCEPTION 'Preview order does not match current results. Refresh and review.' USING ERRCODE = '23514';
  END IF;
  SELECT jsonb_build_object('events', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.sort_order,x.event_id) FROM public.result_display_event_order x),'[]'::jsonb),
                            'items', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.sort_order,x.result_id) FROM public.result_display_item_order x),'[]'::jsonb)) INTO before_order;
  SELECT public.publish_selected_draft_results(p_ids) INTO n;
  DELETE FROM public.result_display_item_order;
  DELETE FROM public.result_display_event_order;
  INSERT INTO public.result_display_event_order(event_id,sort_order)
    SELECT (g->>'event_id')::uuid, ordinal::integer FROM jsonb_array_elements(p_groups) WITH ORDINALITY a(g,ordinal);
  INSERT INTO public.result_display_item_order(result_id,sort_order)
    SELECT item::uuid, item_order::integer FROM jsonb_array_elements(p_groups) g
    CROSS JOIN LATERAL jsonb_array_elements_text(g->'result_ids') WITH ORDINALITY x(item,item_order);
  INSERT INTO public.admin_audit_log(actor_id, action, entity_table, before_data, after_data)
    VALUES (auth.uid(), 'RESULT_DISPLAY_ORDER_PUBLISH', 'result_display_order', before_order, p_groups);
  RETURN n;
END;
$$;
REVOKE ALL ON FUNCTION public.publish_preview_with_order(uuid[], jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_preview_with_order(uuid[], jsonb, jsonb) TO authenticated;
