CREATE TABLE public.race_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'lobby' CHECK (status IN ('lobby','racing','finished','closed')),
  starts_at timestamptz,
  winner_id uuid,
  winner_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.race_room_members (
  room_id uuid NOT NULL REFERENCES public.race_rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('player','spectator')),
  status text NOT NULL CHECK (status IN ('invited','accepted','declined','left')),
  nickname text,
  avatar text,
  inviter_name text,
  finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id)
);
ALTER TABLE public.notifications ADD COLUMN race_room_id uuid REFERENCES public.race_rooms(id) ON DELETE CASCADE;

GRANT SELECT ON public.race_rooms TO authenticated;
GRANT SELECT ON public.race_room_members TO authenticated;
GRANT ALL ON public.race_rooms TO service_role;
GRANT ALL ON public.race_room_members TO service_role;
ALTER TABLE public.race_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.race_room_members ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_race_member(_room uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.race_room_members WHERE room_id=_room AND user_id=_user AND status IN ('invited','accepted'))
$$;

CREATE POLICY "race rooms visible to members" ON public.race_rooms FOR SELECT TO authenticated USING (public.is_race_member(id, auth.uid()));
CREATE POLICY "race members visible to members" ON public.race_room_members FOR SELECT TO authenticated USING (public.is_race_member(room_id, auth.uid()));

CREATE OR REPLACE FUNCTION public.create_race_room()
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); p public.profiles; rid uuid;
BEGIN
  SELECT * INTO p FROM public.profiles WHERE id=me AND NOT banned;
  IF p.id IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  UPDATE public.race_rooms SET status='closed' WHERE host_id=me AND status IN ('lobby','finished');
  INSERT INTO public.race_rooms(host_id) VALUES (me) RETURNING id INTO rid;
  INSERT INTO public.race_room_members(room_id,user_id,role,status,nickname,avatar) VALUES (rid,me,'player','accepted',p.ff_nickname,p.avatar_url);
  RETURN rid;
END $$;

CREATE OR REPLACE FUNCTION public.race_invite_candidates(_room uuid)
RETURNS TABLE(user_id uuid, nickname text, level integer, avatar text, relation text, status text, role text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH me AS (SELECT auth.uid() AS id),
  c AS (
    SELECT m2.user_id AS uid, 'clan'::text AS rel FROM public.clan_members m1 JOIN public.clan_members m2 ON m2.clan_id=m1.clan_id AND m2.status='active'
      WHERE m1.user_id=(SELECT id FROM me) AND m1.status='active'
    UNION SELECT CASE WHEN f.requester_id=(SELECT id FROM me) THEN f.addressee_id ELSE f.requester_id END, 'friend' FROM public.friendships f
      WHERE f.status='accepted' AND (SELECT id FROM me) IN (f.requester_id,f.addressee_id)
    UNION SELECT followed_id, 'follow' FROM public.player_follows WHERE follower_id=(SELECT id FROM me)
  )
  SELECT p.id, p.ff_nickname, p.ff_level, p.avatar_url, min(c.rel), rm.status, rm.role
  FROM c JOIN public.profiles p ON p.id=c.uid AND NOT p.banned AND p.ff_uid IS NOT NULL
  LEFT JOIN public.race_room_members rm ON rm.room_id=_room AND rm.user_id=p.id
  WHERE p.id<>(SELECT id FROM me) AND EXISTS (SELECT 1 FROM public.race_rooms r WHERE r.id=_room AND r.host_id=(SELECT id FROM me))
  GROUP BY p.id, p.ff_nickname, p.ff_level, p.avatar_url, rm.status, rm.role
  ORDER BY min(c.rel), p.ff_nickname
  LIMIT 100
$$;

CREATE OR REPLACE FUNCTION public.invite_race_player(_room uuid, _user uuid, _role text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); r public.race_rooms; t public.profiles; host text; n int;
BEGIN
  SELECT * INTO r FROM public.race_rooms WHERE id=_room FOR UPDATE;
  IF r.id IS NULL OR r.host_id<>me OR r.status NOT IN ('lobby','finished') THEN RETURN 'invalid'; END IF;
  IF _role NOT IN ('player','spectator') OR _user=me THEN RETURN 'invalid'; END IF;
  SELECT * INTO t FROM public.profiles WHERE id=_user AND NOT banned AND ff_uid IS NOT NULL;
  IF t.id IS NULL THEN RETURN 'invalid'; END IF;
  IF EXISTS (SELECT 1 FROM public.race_room_members WHERE room_id=_room AND user_id=_user AND status='accepted') THEN RETURN 'already'; END IF;
  SELECT count(*) INTO n FROM public.race_room_members WHERE room_id=_room AND role=_role AND status IN ('accepted','invited');
  IF (_role='player' AND n>=6) OR (_role='spectator' AND n>=30) THEN RETURN 'full'; END IF;
  SELECT ff_nickname INTO host FROM public.profiles WHERE id=me;
  INSERT INTO public.race_room_members(room_id,user_id,role,status,nickname,avatar,inviter_name,created_at)
  VALUES (_room,_user,_role,'invited',t.ff_nickname,t.avatar_url,host,now())
  ON CONFLICT (room_id,user_id) DO UPDATE SET role=EXCLUDED.role,status='invited',inviter_name=EXCLUDED.inviter_name,created_at=now();
  INSERT INTO public.notifications(user_id,type,actor_id,actor_name,race_room_id,body_ro,body_ru)
  VALUES (_user,'race_invite',me,host,_room,
    '🏁 '||coalesce(host,'Un jucător')||' te cheamă la o cursă DEMO '||CASE _role WHEN 'player' THEN 'ca pilot' ELSE 'ca spectator' END||'.',
    '🏁 '||coalesce(host,'Игрок')||' зовёт тебя в ДЕМО-гонку '||CASE _role WHEN 'player' THEN 'пилотом' ELSE 'зрителем' END||'.');
  RETURN 'ok';
END $$;

CREATE OR REPLACE FUNCTION public.respond_race_invite(_room uuid, _accept boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); m public.race_room_members; n int;
BEGIN
  SELECT * INTO m FROM public.race_room_members WHERE room_id=_room AND user_id=me AND status='invited' FOR UPDATE;
  IF m.room_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.race_rooms WHERE id=_room AND status IN ('lobby','racing','finished')) THEN RETURN 'invalid'; END IF;
  IF NOT _accept THEN UPDATE public.race_room_members SET status='declined' WHERE room_id=_room AND user_id=me; RETURN 'ok'; END IF;
  IF m.role='player' THEN
    SELECT count(*) INTO n FROM public.race_room_members WHERE room_id=_room AND role='player' AND status='accepted';
    IF n>=6 OR EXISTS (SELECT 1 FROM public.race_rooms WHERE id=_room AND status='racing') THEN m.role:='spectator'; END IF;
  END IF;
  UPDATE public.race_room_members SET status='accepted', role=m.role WHERE room_id=_room AND user_id=me;
  UPDATE public.notifications SET read=true WHERE user_id=me AND race_room_id=_room;
  RETURN 'ok';
END $$;

CREATE OR REPLACE FUNCTION public.move_race_seat(_room uuid, _role text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); n int;
BEGIN
  IF _role NOT IN ('player','spectator') THEN RETURN 'invalid'; END IF;
  PERFORM 1 FROM public.race_rooms WHERE id=_room AND status IN ('lobby','finished') FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM public.race_room_members WHERE room_id=_room AND user_id=me AND status='accepted') THEN RETURN 'invalid'; END IF;
  IF _role='player' THEN SELECT count(*) INTO n FROM public.race_room_members WHERE room_id=_room AND role='player' AND status='accepted' AND user_id<>me; IF n>=6 THEN RETURN 'full'; END IF;
  ELSE SELECT count(*) INTO n FROM public.race_room_members WHERE room_id=_room AND role='spectator' AND status='accepted' AND user_id<>me; IF n>=30 THEN RETURN 'full'; END IF; END IF;
  UPDATE public.race_room_members SET role=_role WHERE room_id=_room AND user_id=me;
  RETURN 'ok';
END $$;

CREATE OR REPLACE FUNCTION public.start_race_room(_room uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); n int;
BEGIN
  PERFORM 1 FROM public.race_rooms WHERE id=_room AND host_id=me AND status IN ('lobby','finished') FOR UPDATE;
  IF NOT FOUND THEN RETURN 'invalid'; END IF;
  SELECT count(*) INTO n FROM public.race_room_members WHERE room_id=_room AND role='player' AND status='accepted';
  IF n<2 THEN RETURN 'need_players'; END IF;
  UPDATE public.race_room_members SET finished_at=NULL WHERE room_id=_room;
  UPDATE public.race_rooms SET status='racing', starts_at=now()+interval '5 seconds', winner_id=NULL, winner_name=NULL WHERE id=_room;
  RETURN 'ok';
END $$;

CREATE OR REPLACE FUNCTION public.finish_race_room(_room uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); r public.race_rooms; nick text;
BEGIN
  SELECT * INTO r FROM public.race_rooms WHERE id=_room FOR UPDATE;
  IF r.id IS NULL OR r.status<>'racing' OR now() < r.starts_at + interval '18 seconds' THEN RETURN 'invalid'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.race_room_members WHERE room_id=_room AND user_id=me AND role='player' AND status='accepted' AND finished_at IS NULL) THEN RETURN 'invalid'; END IF;
  UPDATE public.race_room_members SET finished_at=now() WHERE room_id=_room AND user_id=me RETURNING nickname INTO nick;
  IF r.winner_id IS NULL THEN UPDATE public.race_rooms SET winner_id=me, winner_name=nick WHERE id=_room; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.race_room_members WHERE room_id=_room AND role='player' AND status='accepted' AND finished_at IS NULL) THEN
    UPDATE public.race_rooms SET status='finished' WHERE id=_room;
  END IF;
  RETURN 'ok';
END $$;

CREATE OR REPLACE FUNCTION public.end_race_room(_room uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.race_rooms SET status='finished' WHERE id=_room AND host_id=auth.uid() AND status='racing';
  RETURN CASE WHEN FOUND THEN 'ok' ELSE 'invalid' END;
END $$;

CREATE OR REPLACE FUNCTION public.leave_race_room(_room uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid();
BEGIN
  IF EXISTS (SELECT 1 FROM public.race_rooms WHERE id=_room AND host_id=me) THEN
    UPDATE public.race_rooms SET status='closed' WHERE id=_room; RETURN 'ok';
  END IF;
  UPDATE public.race_room_members SET status='left' WHERE room_id=_room AND user_id=me AND status='accepted';
  RETURN 'ok';
END $$;

REVOKE EXECUTE ON FUNCTION public.create_race_room(), public.race_invite_candidates(uuid), public.invite_race_player(uuid,uuid,text), public.respond_race_invite(uuid,boolean), public.move_race_seat(uuid,text), public.start_race_room(uuid), public.finish_race_room(uuid), public.end_race_room(uuid), public.leave_race_room(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_race_room(), public.race_invite_candidates(uuid), public.invite_race_player(uuid,uuid,text), public.respond_race_invite(uuid,boolean), public.move_race_seat(uuid,text), public.start_race_room(uuid), public.finish_race_room(uuid), public.end_race_room(uuid), public.leave_race_room(uuid), public.is_race_member(uuid,uuid) TO authenticated;

ALTER TABLE public.race_rooms REPLICA IDENTITY FULL;
ALTER TABLE public.race_room_members REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.race_rooms, public.race_room_members;