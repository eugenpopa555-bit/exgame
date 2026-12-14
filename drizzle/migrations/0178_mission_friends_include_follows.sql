-- A player followed today also counts for the daily "add friends" mission.
-- Distinct peers prevent a follow and a friendship request for the same player counting twice.
CREATE OR REPLACE FUNCTION public.mission_counts(_user uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
 WITH d AS (SELECT (now() AT TIME ZONE 'Europe/Chisinau')::date AS day),
 r AS (SELECT day, (day::timestamp AT TIME ZONE 'Europe/Chisinau') AS s, ((day + 1)::timestamp AT TIME ZONE 'Europe/Chisinau') AS e FROM d)
 SELECT jsonb_build_object(
  'day', r.day,
  'videos', (SELECT count(*) FROM public.social_items i WHERE i.user_id = _user AND i.kind = 'post' AND i.mime LIKE 'video/%' AND i.status NOT IN ('draft','deleted') AND i.published_at >= r.s AND i.published_at < r.e),
  'stories', (SELECT count(*) FROM public.social_items i WHERE i.user_id = _user AND i.kind = 'story' AND i.status NOT IN ('draft','deleted') AND i.published_at >= r.s AND i.published_at < r.e),
  'likes', (SELECT count(*) FROM public.social_interactions x JOIN public.social_items i ON i.id = x.item_id WHERE x.user_id = _user AND x.kind = 'like' AND i.user_id <> _user AND x.created_at >= r.s AND x.created_at < r.e),
  'friends', (SELECT count(DISTINCT events.peer_id) FROM (
    SELECT p.followed_id AS peer_id FROM public.player_follows p
      WHERE p.follower_id = _user AND p.created_at >= r.s AND p.created_at < r.e
    UNION ALL
    SELECT f.addressee_id AS peer_id FROM public.friendships f
      WHERE f.requester_id = _user AND f.created_at >= r.s AND f.created_at < r.e
    UNION ALL
    SELECT f.requester_id AS peer_id FROM public.friendships f
      WHERE f.addressee_id = _user AND f.status = 'accepted' AND f.responded_at >= r.s AND f.responded_at < r.e
  ) events),
  'comments', (SELECT count(*) FROM public.social_comments c WHERE c.user_id = _user AND NOT c.deleted AND c.created_at >= r.s AND c.created_at < r.e),
  'follows', (SELECT count(*) FROM public.player_follows p WHERE p.follower_id = _user AND p.created_at >= r.s AND p.created_at < r.e)
 ) FROM r
$$;
REVOKE ALL ON FUNCTION public.mission_counts(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mission_counts(uuid) TO service_role;
