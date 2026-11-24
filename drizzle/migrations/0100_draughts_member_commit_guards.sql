ALTER TABLE public.draughts_members ADD COLUMN joined_at timestamptz NOT NULL DEFAULT now();
CREATE OR REPLACE FUNCTION public.draughts_commit(_room uuid,_caller uuid,_version integer,_state jsonb,_start boolean DEFAULT false) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.draughts_rooms; elapsed bigint; w uuid;
BEGIN
 SELECT * INTO r FROM public.draughts_rooms WHERE id=_room FOR UPDATE;
 IF r.id IS NULL OR r.version<>_version OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_caller AND NOT banned) OR NOT EXISTS(SELECT 1 FROM public.draughts_members WHERE room_id=r.id AND user_id=_caller AND status='accepted' AND role<>'spectator') THEN RETURN false; END IF;
 IF (SELECT count(*) FROM public.draughts_members WHERE room_id=r.id AND status='accepted' AND ((role='white' AND user_id=r.host_id) OR (role='black' AND user_id=r.black_id)))<>2 THEN RETURN false; END IF;
 IF _start THEN
  IF r.host_id<>_caller OR r.status<>'waiting' OR r.black_id IS NULL OR (SELECT count(*) FROM public.draughts_members WHERE room_id=r.id AND status='accepted' AND role<>'spectator' AND ready)<>2 THEN RETURN false; END IF;
  UPDATE public.draughts_rooms SET state=_state,status='playing',turn_at=clock_timestamp(),updated_at=now(),version=version+1 WHERE id=r.id; RETURN true;
 END IF;
 IF r.status<>'playing' OR _caller<>(CASE WHEN r.state->>'turn'='white' THEN r.host_id ELSE r.black_id END) THEN RETURN false; END IF;
 elapsed:=greatest(0,floor(extract(epoch FROM (clock_timestamp()-r.turn_at))*1000)::bigint);
 IF elapsed>=(CASE WHEN r.state->>'turn'='white' THEN r.white_ms ELSE r.black_ms END) THEN RETURN false; END IF;
 w:=CASE _state->>'winner' WHEN 'white' THEN r.host_id WHEN 'black' THEN r.black_id ELSE NULL END;
 UPDATE public.draughts_rooms SET state=_state,white_ms=CASE WHEN r.state->>'turn'='white' THEN r.white_ms-elapsed ELSE r.white_ms END,black_ms=CASE WHEN r.state->>'turn'='black' THEN r.black_ms-elapsed ELSE r.black_ms END,turn_at=clock_timestamp(),version=version+1,updated_at=now(),status=CASE WHEN _state->>'winner' IS NOT NULL THEN 'finished' ELSE 'playing' END,winner_id=w,result=CASE WHEN _state->>'winner'='draw' THEN 'draw' WHEN w IS NOT NULL THEN 'board' ELSE NULL END WHERE id=r.id; RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.draughts_commit(uuid,uuid,integer,jsonb,boolean) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.draughts_commit(uuid,uuid,integer,jsonb,boolean) TO service_role;