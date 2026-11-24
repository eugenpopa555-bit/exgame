CREATE FUNCTION public.draughts_action(_action text,_room uuid DEFAULT NULL,_target uuid DEFAULT NULL,_body text DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE me uuid:=auth.uid(); p public.profiles; r public.draughts_rooms; m public.draughts_members; rid uuid; n integer; elapsed integer;
BEGIN
 SELECT * INTO p FROM public.profiles WHERE id=me AND NOT banned; IF p.id IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 IF _action='match' THEN
  IF NOT public.game_is_open('russian-draughts') OR EXISTS(SELECT 1 FROM public.game_schedules WHERE game='russian-draughts' AND NOT visible) THEN RAISE EXCEPTION 'Game closed'; END IF;
  PERFORM pg_advisory_xact_lock(761883);
  SELECT d.id INTO rid FROM public.draughts_rooms d JOIN public.draughts_members dm ON dm.room_id=d.id WHERE dm.user_id=me AND dm.role<>'spectator' AND dm.status='accepted' AND d.status IN('waiting','playing') ORDER BY d.created_at DESC LIMIT 1;
  IF rid IS NOT NULL THEN RETURN rid; END IF;
  SELECT * INTO r FROM public.draughts_rooms WHERE status='waiting' AND black_id IS NULL AND host_id<>me AND updated_at>now()-interval '90 seconds' ORDER BY created_at LIMIT 1 FOR UPDATE;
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
  IF m.user_id IS NULL OR m.status<>'invited' OR r.status='closed' THEN RAISE EXCEPTION 'No invitation'; END IF;
  SELECT count(*) INTO n FROM public.draughts_members WHERE room_id=r.id AND role='spectator' AND status='accepted'; IF n>=30 THEN RAISE EXCEPTION 'Spectators full'; END IF;
  UPDATE public.draughts_members SET status='accepted' WHERE room_id=r.id AND user_id=me; RETURN r.id;
 END IF;
 IF m.user_id IS NULL OR m.status<>'accepted' THEN RAISE EXCEPTION 'Forbidden'; END IF;
 IF _action='tick' THEN
  IF r.status='waiting' THEN UPDATE public.draughts_rooms SET updated_at=now() WHERE id=r.id AND host_id=me; END IF;
  IF r.status='playing' THEN
   elapsed:=greatest(0,floor(extract(epoch FROM (clock_timestamp()-r.turn_at))*1000)::integer);
   IF (r.state->>'turn'='white' AND elapsed>=r.white_ms) OR (r.state->>'turn'='black' AND elapsed>=r.black_ms) THEN
    UPDATE public.draughts_rooms SET status='finished',winner_id=CASE WHEN r.state->>'turn'='white' THEN r.black_id ELSE r.host_id END,result='timeout',version=version+1,updated_at=now() WHERE id=r.id;
   END IF;
  END IF;
 ELSIF _action='invite' THEN
  IF m.role='spectator' OR r.status='closed' OR _target=me THEN RAISE EXCEPTION 'Forbidden'; END IF;
  SELECT count(*) INTO n FROM public.draughts_members WHERE room_id=r.id AND role='spectator' AND status IN('accepted','invited'); IF n>=30 THEN RAISE EXCEPTION 'Spectators full'; END IF;
  IF NOT public.dm_allowed(me,_target) AND NOT EXISTS(SELECT 1 FROM public.clan_members a JOIN public.clan_members b ON a.clan_id=b.clan_id WHERE a.user_id=me AND b.user_id=_target AND public.is_active_member(a.clan_id,me) AND public.is_active_member(b.clan_id,_target)) THEN RAISE EXCEPTION 'Not connected'; END IF;
  INSERT INTO public.draughts_members(room_id,user_id,role,status,nickname,avatar) SELECT r.id,id,'spectator','invited',ff_nickname,avatar_url FROM public.profiles WHERE id=_target AND NOT banned ON CONFLICT DO NOTHING;
 ELSIF _action='ready' THEN
  IF m.role='spectator' OR r.status<>'waiting' THEN RAISE EXCEPTION 'Forbidden'; END IF; UPDATE public.draughts_members SET ready=NOT ready WHERE room_id=r.id AND user_id=me;
 ELSIF _action='chat' THEN
  IF r.status='closed' OR _body IS NULL OR length(trim(_body)) NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Invalid message'; END IF;
  IF EXISTS(SELECT 1 FROM public.draughts_messages WHERE user_id=me AND created_at>clock_timestamp()-interval '1 second') THEN RAISE EXCEPTION 'Slow down'; END IF;
  INSERT INTO public.draughts_messages(room_id,user_id,nickname,body) VALUES(r.id,me,p.ff_nickname,trim(_body));
 ELSIF _action='draw' THEN
  IF m.role='spectator' OR r.status<>'playing' THEN RAISE EXCEPTION 'Forbidden'; END IF;
  IF r.draw_by IS NOT NULL AND r.draw_by<>me THEN UPDATE public.draughts_rooms SET status='finished',result='draw',winner_id=NULL,version=version+1 WHERE id=r.id; ELSE UPDATE public.draughts_rooms SET draw_by=me WHERE id=r.id; END IF;
 ELSIF _action='leave' THEN
  UPDATE public.draughts_members SET status='left' WHERE room_id=r.id AND user_id=me;
  IF m.role<>'spectator' THEN UPDATE public.draughts_rooms SET status=CASE WHEN r.status='playing' THEN 'finished' WHEN r.status='waiting' THEN 'closed' ELSE status END,winner_id=CASE WHEN r.status='playing' THEN CASE WHEN me=r.host_id THEN r.black_id ELSE r.host_id END ELSE winner_id END,result=CASE WHEN r.status='playing' THEN 'resigned' ELSE result END,version=version+1 WHERE id=r.id; END IF;
 ELSE RAISE EXCEPTION 'Unknown action'; END IF; RETURN r.id;
END $$;
REVOKE ALL ON FUNCTION public.draughts_action(text,uuid,uuid,text) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.draughts_action(text,uuid,uuid,text) TO authenticated;
CREATE FUNCTION public.draughts_commit(_room uuid,_caller uuid,_version integer,_state jsonb,_start boolean DEFAULT false) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.draughts_rooms; elapsed integer; w uuid;
BEGIN
 SELECT * INTO r FROM public.draughts_rooms WHERE id=_room FOR UPDATE;
 IF r.id IS NULL OR r.version<>_version OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_caller AND NOT banned) THEN RETURN false; END IF;
 IF _start THEN
  IF r.host_id<>_caller OR r.status<>'waiting' OR r.black_id IS NULL OR (SELECT count(*) FROM public.draughts_members WHERE room_id=r.id AND status='accepted' AND role<>'spectator' AND ready)<>2 THEN RETURN false; END IF;
  UPDATE public.draughts_rooms SET state=_state,status='playing',turn_at=clock_timestamp(),updated_at=now(),version=version+1 WHERE id=r.id; RETURN true;
 END IF;
 IF r.status<>'playing' OR _caller<>(CASE WHEN r.state->>'turn'='white' THEN r.host_id ELSE r.black_id END) THEN RETURN false; END IF;
 elapsed:=greatest(0,floor(extract(epoch FROM (clock_timestamp()-r.turn_at))*1000)::integer);
 IF elapsed>=(CASE WHEN r.state->>'turn'='white' THEN r.white_ms ELSE r.black_ms END) THEN RETURN false; END IF;
 w:=CASE _state->>'winner' WHEN 'white' THEN r.host_id WHEN 'black' THEN r.black_id ELSE NULL END;
 UPDATE public.draughts_rooms SET state=_state,white_ms=CASE WHEN r.state->>'turn'='white' THEN r.white_ms-elapsed ELSE r.white_ms END,black_ms=CASE WHEN r.state->>'turn'='black' THEN r.black_ms-elapsed ELSE r.black_ms END,turn_at=clock_timestamp(),version=version+1,updated_at=now(),status=CASE WHEN _state->>'winner' IS NOT NULL THEN 'finished' ELSE 'playing' END,winner_id=w,result=CASE WHEN _state->>'winner'='draw' THEN 'draw' WHEN w IS NOT NULL THEN 'board' ELSE NULL END WHERE id=r.id; RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.draughts_commit(uuid,uuid,integer,jsonb,boolean) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.draughts_commit(uuid,uuid,integer,jsonb,boolean) TO service_role;