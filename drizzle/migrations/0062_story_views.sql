CREATE TABLE public.social_story_views (
  item_id uuid NOT NULL REFERENCES public.social_items(id) ON DELETE CASCADE,
  viewer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (item_id, viewer_id)
);
GRANT ALL ON public.social_story_views TO service_role;
ALTER TABLE public.social_story_views ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.social_mark_story_view(_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;
  IF NOT EXISTS (SELECT 1 FROM social_items WHERE id=_id AND kind='story' AND user_id<>auth.uid()) THEN RETURN; END IF;
  IF NOT public.social_visible(_id, auth.uid()) THEN RETURN; END IF;
  INSERT INTO social_story_views(item_id, viewer_id) VALUES (_id, auth.uid()) ON CONFLICT DO NOTHING;
END $$;

CREATE OR REPLACE FUNCTION public.social_story_viewers(_id uuid)
RETURNS TABLE(user_id uuid, nickname text, avatar text, level integer, liked boolean, viewed_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT v.viewer_id, p.ff_nickname, p.avatar_url, p.ff_level,
    EXISTS (SELECT 1 FROM social_interactions i WHERE i.item_id=v.item_id AND i.user_id=v.viewer_id AND i.kind='like'),
    v.viewed_at
  FROM social_story_views v JOIN profiles p ON p.id=v.viewer_id
  WHERE v.item_id=_id AND EXISTS (SELECT 1 FROM social_items s WHERE s.id=_id AND s.user_id=auth.uid())
  ORDER BY v.viewed_at DESC LIMIT 500
$$;
REVOKE ALL ON FUNCTION public.social_mark_story_view(uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.social_story_viewers(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.social_mark_story_view(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.social_story_viewers(uuid) TO authenticated;