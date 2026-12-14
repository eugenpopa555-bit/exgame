CREATE TABLE public.mission_days (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  day date NOT NULL,
  ff_kills_base integer,
  ff_games_base integer,
  ff_kills integer,
  ff_games integer,
  ff_checked_at timestamptz,
  ff_claimed_at timestamptz,
  ex_claimed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, day)
);
REVOKE ALL ON public.mission_days FROM anon, authenticated;
GRANT SELECT ON public.mission_days TO authenticated;
GRANT ALL ON public.mission_days TO service_role;
ALTER TABLE public.mission_days ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read their own missions" ON public.mission_days FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

ALTER TABLE public.coin_ledger DROP CONSTRAINT coin_ledger_kind_check;
ALTER TABLE public.coin_ledger ADD CONSTRAINT coin_ledger_kind_check CHECK (kind IN ('training','stake','win','refund','mission'));

-- What the player really did in the app today (Chisinau day); read only by the server.
CREATE FUNCTION public.mission_counts(_user uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
 WITH d AS (SELECT (now() AT TIME ZONE 'Europe/Chisinau')::date AS day),
 r AS (SELECT day, (day::timestamp AT TIME ZONE 'Europe/Chisinau') AS s, ((day + 1)::timestamp AT TIME ZONE 'Europe/Chisinau') AS e FROM d)
 SELECT jsonb_build_object(
  'day', r.day,
  'videos', (SELECT count(*) FROM public.social_items i WHERE i.user_id = _user AND i.kind = 'post' AND i.mime LIKE 'video/%' AND i.status NOT IN ('draft','deleted') AND i.published_at >= r.s AND i.published_at < r.e),
  'stories', (SELECT count(*) FROM public.social_items i WHERE i.user_id = _user AND i.kind = 'story' AND i.status NOT IN ('draft','deleted') AND i.published_at >= r.s AND i.published_at < r.e),
  'likes', (SELECT count(*) FROM public.social_interactions x JOIN public.social_items i ON i.id = x.item_id WHERE x.user_id = _user AND x.kind = 'like' AND i.user_id <> _user AND x.created_at >= r.s AND x.created_at < r.e),
  'friends', (SELECT count(*) FROM public.friendships f WHERE (f.requester_id = _user AND f.created_at >= r.s AND f.created_at < r.e) OR (f.addressee_id = _user AND f.status = 'accepted' AND f.responded_at >= r.s AND f.responded_at < r.e)),
  'comments', (SELECT count(*) FROM public.social_comments c WHERE c.user_id = _user AND NOT c.deleted AND c.created_at >= r.s AND c.created_at < r.e),
  'follows', (SELECT count(*) FROM public.player_follows p WHERE p.follower_id = _user AND p.created_at >= r.s AND p.created_at < r.e)
 ) FROM r
$$;
REVOKE ALL ON FUNCTION public.mission_counts(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mission_counts(uuid) TO service_role;

-- Pays one mission group once per day; the server calls it only after it has checked the missions itself.
CREATE FUNCTION public.mission_pay(_user uuid, _group text, _coins integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE today date := (now() AT TIME ZONE 'Europe/Chisinau')::date;
BEGIN
 IF _user IS NULL OR _coins IS NULL OR _coins NOT BETWEEN 1 AND 1000 OR _group IS NULL OR _group NOT IN ('ff','ex') THEN RAISE EXCEPTION 'Invalid claim'; END IF;
 INSERT INTO public.mission_days(user_id, day) VALUES (_user, today) ON CONFLICT (user_id, day) DO NOTHING;
 IF _group = 'ff' THEN
  UPDATE public.mission_days SET ff_claimed_at = now() WHERE user_id = _user AND day = today AND ff_claimed_at IS NULL;
 ELSE
  UPDATE public.mission_days SET ex_claimed_at = now() WHERE user_id = _user AND day = today AND ex_claimed_at IS NULL;
 END IF;
 IF NOT FOUND THEN RETURN NULL; END IF;
 RETURN public.coin_move(_user, _coins, 'mission', NULL);
END $$;
REVOKE ALL ON FUNCTION public.mission_pay(uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mission_pay(uuid, text, integer) TO service_role;