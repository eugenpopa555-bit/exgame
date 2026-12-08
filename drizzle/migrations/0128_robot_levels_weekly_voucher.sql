ALTER TABLE public.draughts_robot_matches ADD COLUMN IF NOT EXISTS level text NOT NULL DEFAULT 'hard' CHECK(level IN('easy','hard'));

DROP FUNCTION IF EXISTS public.start_verified_robot(uuid,jsonb);
CREATE FUNCTION public.start_verified_robot(_caller uuid,_initial jsonb,_level text DEFAULT 'hard') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.profiles; s public.game_schedules; r public.draughts_robot_matches; last_started timestamptz;
BEGIN
 IF _level IS NULL OR _level NOT IN('easy','hard') THEN RAISE EXCEPTION 'Invalid level'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(_caller::text,57124));
 SELECT * INTO p FROM public.profiles WHERE id=_caller AND NOT banned;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Forbidden'; END IF;
 SELECT * INTO s FROM public.game_schedules WHERE game='russian-draughts' FOR SHARE;
 IF s.game IS NULL OR NOT s.visible OR NOT s.enabled OR NOT public.game_is_open('russian-draughts') THEN RAISE EXCEPTION 'Game closed'; END IF;
 SELECT * INTO r FROM public.draughts_robot_matches WHERE user_id=_caller AND status='playing' FOR UPDATE;
 IF r.id IS NOT NULL THEN RETURN to_jsonb(r); END IF;
 SELECT max(created_at) INTO last_started FROM public.draughts_robot_matches WHERE user_id=_caller;
 IF s.mode='daily' AND last_started>clock_timestamp()-interval '24 hours' THEN RAISE EXCEPTION 'Daily limit'; END IF;
 INSERT INTO public.draughts_robot_matches(user_id,state,level,reward_eligible) VALUES(_caller,_initial,_level,s.reward_mode='real' AND p.ff_status='verified' AND p.ff_uid IS NOT NULL) RETURNING * INTO r;
 RETURN to_jsonb(r);
END $$;
REVOKE ALL ON FUNCTION public.start_verified_robot(uuid,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.start_verified_robot(uuid,jsonb,text) TO service_role;

-- A verified win on either level earns the voucher, at most one per player in any 7 days.
CREATE OR REPLACE FUNCTION public.commit_verified_robot(_caller uuid,_match uuid,_version integer,_state jsonb,_white_ms integer,_black_ms integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.draughts_robot_matches; p public.profiles; s public.game_schedules; pid uuid; winner text;
BEGIN
 SELECT * INTO p FROM public.profiles WHERE id=_caller AND NOT banned;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Forbidden'; END IF;
 SELECT * INTO s FROM public.game_schedules WHERE game='russian-draughts' FOR SHARE;
 SELECT * INTO r FROM public.draughts_robot_matches WHERE id=_match AND user_id=_caller FOR UPDATE;
 IF r.id IS NULL THEN RAISE EXCEPTION 'Forbidden'; END IF;
 IF r.status<>'playing' OR r.version<>_version THEN RETURN to_jsonb(r); END IF;
 IF NOT coalesce(s.visible,false) OR NOT coalesce(s.enabled,false) THEN RAISE EXCEPTION 'Game closed'; END IF;
 winner:=_state->>'winner';
 IF (_state->>'turn') NOT IN('white','black') OR (winner IS NOT NULL AND winner NOT IN('white','black','draw')) OR (winner IS NULL AND _state->>'turn'<>'white') THEN RAISE EXCEPTION 'Invalid state'; END IF;
 IF _white_ms NOT BETWEEN 0 AND r.white_ms OR _black_ms NOT BETWEEN 0 AND r.black_ms THEN RAISE EXCEPTION 'Invalid clock'; END IF;
 UPDATE public.draughts_robot_matches SET state=_state,version=version+1,white_ms=_white_ms,black_ms=_black_ms,turn_at=clock_timestamp(),status=CASE WHEN winner IS NOT NULL THEN 'finished' ELSE 'playing' END WHERE id=r.id RETURNING * INTO r;
 IF winner='white' AND r.reward_eligible AND s.reward_mode='real' AND p.ff_status='verified' AND p.ff_uid IS NOT NULL THEN
  PERFORM pg_advisory_xact_lock(hashtextextended(_caller::text,57125));
  IF NOT EXISTS(SELECT 1 FROM public.game_prizes WHERE user_id=_caller AND game='russian-draughts' AND prize_label='Voucher săptămânal' AND created_at>clock_timestamp()-interval '7 days') THEN
   INSERT INTO public.game_prizes(user_id,game,source_key,diamonds,prize_label,ff_uid,nickname,status)
   VALUES(_caller,'russian-draughts','robot-voucher:'||r.id::text,450,'Voucher săptămânal',p.ff_uid,p.ff_nickname,'pending')
   ON CONFLICT(source_key) DO NOTHING RETURNING id INTO pid;
   IF pid IS NULL THEN SELECT id INTO pid FROM public.game_prizes WHERE source_key='robot-voucher:'||r.id::text AND user_id=_caller; END IF;
   UPDATE public.draughts_robot_matches SET prize_id=pid WHERE id=r.id RETURNING * INTO r;
  END IF;
 END IF;
 RETURN to_jsonb(r);
END $$;
REVOKE ALL ON FUNCTION public.commit_verified_robot(uuid,uuid,integer,jsonb,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.commit_verified_robot(uuid,uuid,integer,jsonb,integer,integer) TO service_role;