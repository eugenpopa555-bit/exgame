CREATE OR REPLACE FUNCTION public.social_mark_view(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;
  IF NOT EXISTS (SELECT 1 FROM social_items WHERE id=_id AND status='published' AND user_id<>auth.uid()) THEN RETURN; END IF;
  IF NOT public.social_visible(_id, auth.uid()) THEN RETURN; END IF;
  INSERT INTO social_story_views(item_id, viewer_id) VALUES (_id, auth.uid()) ON CONFLICT DO NOTHING;
END $$;
CREATE OR REPLACE FUNCTION public.social_view_count(_id uuid) RETURNS bigint LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.social_visible(_id, auth.uid()) THEN RETURN 0; END IF;
  RETURN (SELECT count(*) FROM social_story_views WHERE item_id=_id);
END $$;
REVOKE ALL ON FUNCTION public.social_mark_view(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.social_view_count(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.social_mark_view(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.social_view_count(uuid) TO authenticated;