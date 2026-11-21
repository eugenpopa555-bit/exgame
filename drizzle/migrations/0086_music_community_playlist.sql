CREATE OR REPLACE FUNCTION public.music_community_tracks(p_offset integer DEFAULT 0)
RETURNS TABLE(video_id text,title text,channel_title text,favorites_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public
AS $$
  SELECT f.video_id, (array_agg(f.title ORDER BY f.created_at DESC,f.user_id))[1],
    (array_agg(f.channel_title ORDER BY f.created_at DESC,f.user_id))[1], count(*)
  FROM public.music_favorites f
  WHERE auth.uid() IS NOT NULL
  GROUP BY f.video_id
  ORDER BY count(*) DESC, max(f.created_at) DESC, f.video_id
  LIMIT 100 OFFSET greatest(0,least(coalesce(p_offset,0),10000));
$$;
REVOKE ALL ON FUNCTION public.music_community_tracks(integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.music_community_tracks(integer) TO authenticated,service_role;