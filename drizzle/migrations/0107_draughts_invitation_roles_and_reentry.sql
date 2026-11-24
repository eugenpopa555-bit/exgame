CREATE OR REPLACE FUNCTION public.draughts_action(_action text, _room uuid DEFAULT NULL, _target uuid DEFAULT NULL, _body text DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE me uuid:=auth.uid(); p public.profiles; r public.draughts_rooms; m public.draughts_members; rid uuid; n integer; elapsed integer; invite_role text;
BEGIN
 SELECT * INTO p FROM public.profiles WHERE id=me AND NOT banned; IF p.id IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 IF _action IN ('match','invite','invite-player','accept','ready') AND NOT EXISTS (SELECT 1 FROM public.game_schedules WHERE game='russian-draughts' AND visible) THEN RAISE EXCEPTION 'Game hidden'; END IF;
 IF _action IN ('match','accept') THEN PERFORM pg_advisory_xact_lock(761883); END IF;
 IF _action='match' THEN
  IF NOT public.game_is_open('russian-draughts') THEN RAISE EXCEPTION 'Game closed'; END IF;
  SELECT d.id INTO rid FROM public.draughts_rooms d JOIN public.draughts_members dm ON dm.room_id=d.id WHERE dm.user_id=me AND dm.role<>'spectator' AND dm.status='accepted' AND d.status IN('waiting','playing') ORDER BY d.created_at DESC LIMIT 1;
  IF rid IS NOT NULL THEN RETURN rid; END IF;
  SELECT d.* INTO r FROM public.draughts_rooms d WHERE d.status='waiting' AND d.black_id IS NULL AND d.host_id<>me AND d.updated_at>now()-interval '90 seconds'
   AND NOT EXISTS (SELECT 1 FROM public.draughts_members dm WHERE dm.room_id=d.id AND dm.user_id=me)
   AND NOT EXISTS (SELECT 1 FROM public.draughts_members dm WHERE dm.room_id=d.id AND dm.role='black' AND dm.status='invited')
   AND EXISTS (SELECT 1 FROM public.draughts_members dm WHERE dm.room_id=d.id AND dm.user_id=d.host_id AND dm.role='white' AND dm.status='accepted')
   ORDER BY d.created_at LIMIT 1 FOR UPDATE OF d;
  IF r.id IS NOT NULL THEN
   UPDATE public.draughts_rooms SET black_id=me,updated_at=now() WHERE id=r.id;
   INSERT INTO public.draughts_members(room_id,user_id,role,nickname,avatar) VALUES(r.id,me,'black',p.ff_nickname,p.avatar_url);
   INSERT INTO public.game_plays(user_id,game_id) VALUES(me,'russian-draughts') ON CONFLICT DO NOTHING; RETURN r.id;
  END IF;
  INSERT INTO public.draughts_rooms(host_id) VALUES(me) RETURNING id INTO rid;
  INSERT INTO public.draughts_members(room_id,user_id,role,nickname,avatar) VALUES(rid,me,'white',p.ff_nickname,p.avatar_url);
  INSERT INTO public.game_plays(user_id,game_id) VALUES(me,'russian-draughts') ON CONFLICT DO NOTHING; RETURN rid;
 END IF;
 SELECT * INTO r FROM public.draughts_rooms WHERE id=_room FOR UPDATE; IF r.id IS NULL THEN RAISE EXCEPTION 'Room missing'; END IF;
 SELECT * INTO m FROM public.draughts_members WHERE room_id=r.id AND user_id=me;
 IF _action='accept' THEN
  IF m.user_id IS NULL OR m.status NOT IN ('invited','accepted') OR r.status NOT IN ('waiting','playing') THEN RAISE EXCEPTION 'No invitation'; END IF;
  IF m.status='accepted' THEN RETURN r.id; END IF;
  IF m.role='black' THEN
   IF r.status<>'waiting' OR r.black_id IS NOT NULL THEN RAISE EXCEPTION 'Players full'; END IF;
   IF EXISTS (SELECT 1 FROM public.draughts_members dm JOIN public.draughts_rooms d ON d.id=dm.room_id WHERE dm.user_id=me AND dm.status='accepted' AND dm.role<>'spectator' AND d.status IN ('waiting','playing') AND d.id<>r.id) THEN RAISE EXCEPTION 'Already playing'; END IF;
   UPDATE public.draughts_rooms SET black_id=me,updated_at=now() WHERE id=r.id;
   UPDATE public.draughts_members SET status='left' WHERE room_id=r.id AND role='black' AND status='invited' AND user_id<>me;
   INSERT INTO public.game_plays(user_id,game_id) VALUES(me,'russian-draughts') ON CONFLICT DO NOTHING;
  ELSIF m.role='spectator' THEN
   SELECT count(*) INTO n FROM public.draughts_members WHERE room_id=r.id AND role='spectator' AND status='accepted'; IF n>=30 THEN RAISE EXCEPTION 'Spectators full'; END IF;
  ELSE RAISE EXCEPTION 'No invitation'; END IF;
  UPDATE public.draughts_members SET status='accepted',ready=false,joined_at=now() WHERE room_id=r.id AND user_id=me; RETURN r.id;
 END IF;
 IF _action='leave' THEN
  IF m.user_id IS NULL THEN RAISE EXCEPTION 'Forbidden'; END IF;
  IF m.status='left' THEN RETURN r.id; END IF;
  UPDATE public.draughts_members SET status='left',ready=false WHERE room_id=r.id AND user_id=me;
  IF m.status='accepted' AND m.role<>'spectator' AND r.status IN ('waiting','playing') THEN
   UPDATE public.draughts_rooms SET status=CASE WHEN r.status='playing' THEN 'finished' ELSE 'closed' END,winner_id=CASE WHEN r.status='playing' THEN CASE WHEN me=r.host_id THEN r.black_id ELSE r.host_id END ELSE winner_id END,result=CASE WHEN r.status='playing' THEN 'resigned' ELSE result END,version=version+1,updated_at=now() WHERE id=r.id;
  END IF; RETURN r.id;
 END IF;
 IF m.user_id IS NULL OR m.status<>'accepted' THEN RAISE EXCEPTION 'Forbidden'; END IF;
 IF _action='tick' THEN
  IF r.status='waiting' THEN UPDATE public.draughts_rooms SET updated_at=now() WHERE id=r.id AND host_id=me; END IF;
  IF r.status='playing' THEN
   elapsed:=greatest(0,floor(extract(epoch FROM (clock_timestamp()-r.turn_at))*1000)::integer);
   IF (r.state->>'turn'='white' AND elapsed>=r.white_ms) OR (r.state->>'turn'='black' AND elapsed>=r.black_ms) THEN UPDATE public.draughts_rooms SET status='finished',winner_id=CASE WHEN r.state->>'turn'='white' THEN r.black_id ELSE r.host_id END,result='timeout',version=version+1,updated_at=now() WHERE id=r.id; END IF;
  END IF;
 ELSIF _action IN ('invite','invite-player') THEN
  IF m.role='spectator' OR r.status NOT IN ('waiting','playing') OR _target IS NULL OR _target=me OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=_target AND NOT banned) THEN RAISE EXCEPTION 'Forbidden'; END IF;
  invite_role:=CASE WHEN _action='invite-player' THEN 'black' ELSE 'spectator' END;
  IF invite_role='black' AND (me<>r.host_id OR r.status<>'waiting' OR r.black_id IS NOT NULL) THEN RAISE EXCEPTION 'Players full'; END IF;
  IF EXISTS (SELECT 1 FROM public.draughts_members WHERE room_id=r.id AND user_id=_target AND status='accepted') THEN
   IF EXISTS (SELECT 1 FROM public.draughts_members WHERE room_id=r.id AND user_id=_target AND role=invite_role) THEN RETURN r.id; END IF;
   RAISE EXCEPTION 'Already joined';
  END IF;
  IF invite_role='spectator' THEN
   SELECT count(*) INTO n FROM public.draughts_members WHERE room_id=r.id AND role='spectator' AND status IN ('accepted','invited') AND user_id<>_target; IF n>=30 THEN RAISE EXCEPTION 'Spectators full'; END IF;
  END IF;
  IF NOT public.dm_allowed(me,_target) AND NOT EXISTS (SELECT 1 FROM public.clan_members a JOIN public.clan_members b ON a.clan_id=b.clan_id WHERE a.user_id=me AND b.user_id=_target AND public.is_active_member(a.clan_id,me) AND public.is_active_member(b.clan_id,_target)) THEN RAISE EXCEPTION 'Not connected'; END IF;
  INSERT INTO public.draughts_members(room_id,user_id,role,status,nickname,avatar) SELECT r.id,id,invite_role,'invited',ff_nickname,avatar_url FROM public.profiles WHERE id=_target AND NOT banned
   ON CONFLICT(room_id,user_id) DO UPDATE SET role=EXCLUDED.role,status='invited',ready=false,nickname=EXCLUDED.nickname,avatar=EXCLUDED.avatar,joined_at=now();
 ELSIF _action='ready' THEN
  IF m.role='spectator' OR r.status<>'waiting' THEN RAISE EXCEPTION 'Forbidden'; END IF; UPDATE public.draughts_members SET ready=NOT ready WHERE room_id=r.id AND user_id=me;
 ELSIF _action='chat' THEN
  IF r.status NOT IN ('waiting','playing') OR _body IS NULL OR length(trim(_body)) NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Invalid message'; END IF;
  IF EXISTS (SELECT 1 FROM public.draughts_messages WHERE user_id=me AND created_at>clock_timestamp()-interval '1 second') THEN RAISE EXCEPTION 'Slow down'; END IF;
  INSERT INTO public.draughts_messages(room_id,user_id,nickname,body) VALUES(r.id,me,p.ff_nickname,trim(_body));
 ELSIF _action='draw' THEN
  IF m.role='spectator' OR r.status<>'playing' THEN RAISE EXCEPTION 'Forbidden'; END IF;
  IF r.draw_by IS NOT NULL AND r.draw_by<>me THEN UPDATE public.draughts_rooms SET status='finished',result='draw',winner_id=NULL,version=version+1 WHERE id=r.id; ELSE UPDATE public.draughts_rooms SET draw_by=me WHERE id=r.id; END IF;
 ELSE RAISE EXCEPTION 'Unknown action'; END IF; RETURN r.id;
END $$;
REVOKE ALL ON FUNCTION public.draughts_action(text,uuid,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.draughts_action(text,uuid,uuid,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.draughts_my_rooms() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(to_jsonb(history) ORDER BY history.joined_at DESC),'[]'::jsonb) FROM (
  SELECT m.room_id,m.role,m.status,m.joined_at,jsonb_build_object('id',r.id,'status',r.status,'created_at',r.created_at,'winner_id',CASE WHEN m.status<>'invited' THEN r.winner_id END,'result',CASE WHEN m.status<>'invited' THEN r.result END) AS draughts_rooms
  FROM public.draughts_members m JOIN public.draughts_rooms r ON r.id=m.room_id JOIN public.profiles p ON p.id=m.user_id
  WHERE m.user_id=auth.uid() AND NOT p.banned AND (m.status<>'invited' OR r.status IN ('waiting','playing'))
  ORDER BY m.joined_at DESC LIMIT 30
 ) history
$$;
REVOKE ALL ON FUNCTION public.draughts_my_rooms() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.draughts_my_rooms() TO authenticated;
