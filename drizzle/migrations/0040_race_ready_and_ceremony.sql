ALTER TABLE public.race_room_members ADD COLUMN ready_at timestamptz;

CREATE OR REPLACE FUNCTION public.set_race_ready(_room uuid, _ready boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid();
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.race_rooms WHERE id=_room AND status IN ('lobby','finished')) THEN RETURN 'invalid'; END IF;
  UPDATE public.race_room_members SET ready_at=CASE WHEN _ready THEN now() ELSE NULL END
    WHERE room_id=_room AND user_id=me AND role='player' AND status='accepted';
  RETURN CASE WHEN FOUND THEN 'ok' ELSE 'not_player' END;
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
  UPDATE public.race_room_members SET status='accepted', role=m.role, ready_at=NULL WHERE room_id=_room AND user_id=me;
  IF m.role='player' THEN UPDATE public.race_room_members SET ready_at=NULL WHERE room_id=_room; END IF;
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
  UPDATE public.race_room_members SET role=_role, ready_at=NULL WHERE room_id=_room AND user_id=me;
  UPDATE public.race_room_members SET ready_at=NULL WHERE room_id=_room;
  RETURN 'ok';
END $$;

CREATE OR REPLACE FUNCTION public.start_race_room(_room uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); n int; confirmed int;
BEGIN
  PERFORM 1 FROM public.race_rooms WHERE id=_room AND host_id=me AND status IN ('lobby','finished') FOR UPDATE;
  IF NOT FOUND THEN RETURN 'invalid'; END IF;
  SELECT count(*), count(ready_at) INTO n, confirmed FROM public.race_room_members WHERE room_id=_room AND role='player' AND status='accepted';
  IF n<2 THEN RETURN 'need_players'; END IF;
  IF confirmed<>n THEN RETURN 'not_ready'; END IF;
  UPDATE public.race_room_members SET finished_at=NULL, ready_at=NULL WHERE room_id=_room;
  UPDATE public.race_rooms SET status='racing', starts_at=now()+((n*700+1800)::text||' milliseconds')::interval, winner_id=NULL, winner_name=NULL WHERE id=_room;
  RETURN 'ok';
END $$;

CREATE OR REPLACE FUNCTION public.leave_race_room(_room uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); leaving_player boolean;
BEGIN
  IF EXISTS (SELECT 1 FROM public.race_rooms WHERE id=_room AND host_id=me) THEN
    UPDATE public.race_rooms SET status='closed' WHERE id=_room; RETURN 'ok';
  END IF;
  SELECT role='player' INTO leaving_player FROM public.race_room_members WHERE room_id=_room AND user_id=me AND status='accepted';
  UPDATE public.race_room_members SET status='left', ready_at=NULL WHERE room_id=_room AND user_id=me AND status='accepted';
  IF leaving_player THEN UPDATE public.race_room_members SET ready_at=NULL WHERE room_id=_room; END IF;
  RETURN 'ok';
END $$;

REVOKE EXECUTE ON FUNCTION public.set_race_ready(uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_race_ready(uuid,boolean) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.respond_race_invite(uuid,boolean), public.move_race_seat(uuid,text), public.start_race_room(uuid), public.leave_race_room(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_race_invite(uuid,boolean), public.move_race_seat(uuid,text), public.start_race_room(uuid), public.leave_race_room(uuid) TO authenticated;