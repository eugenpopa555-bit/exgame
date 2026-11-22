ALTER TABLE public.game_schedules ADD COLUMN reward_mode text NOT NULL DEFAULT 'real' CHECK (reward_mode IN ('real','test'));
ALTER TABLE public.racing_attempts ADD COLUMN real_prizes boolean NOT NULL DEFAULT false;
CREATE OR REPLACE FUNCTION public.game_has_real_prizes(_game text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT coalesce((SELECT reward_mode='real' FROM public.game_schedules WHERE game=_game),false) $$;
REVOKE ALL ON FUNCTION public.game_has_real_prizes(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.game_has_real_prizes(text) TO authenticated,service_role;
DO $migration$
DECLARE original text; changed text;
BEGIN
 SELECT pg_get_functiondef('public.spin_lucky_wheel()'::regprocedure) INTO original;
 changed:=replace(original,'IF EXISTS (SELECT 1 FROM public.profiles WHERE id = u AND ff_uid IS NOT NULL AND NOT banned)', 'IF public.game_has_real_prizes(''lucky-wheel'') AND EXISTS (SELECT 1 FROM public.profiles WHERE id = u AND ff_uid IS NOT NULL AND NOT banned)');
 IF changed=original THEN RAISE EXCEPTION 'Wheel guard insertion failed'; END IF;
 EXECUTE changed;
 SELECT pg_get_functiondef('public.reward_wheel_status()'::regprocedure) INTO original;
 changed:=replace(original,'''prizesAvailable'', public.game_is_open', '''rewardMode'', CASE WHEN public.game_has_real_prizes(''lucky-wheel'') THEN ''real'' ELSE ''test'' END, ''prizesAvailable'', public.game_has_real_prizes(''lucky-wheel'') AND public.game_is_open');
 IF changed=original THEN RAISE EXCEPTION 'Wheel status insertion failed'; END IF;
 EXECUTE changed;
 SELECT pg_get_functiondef('public.record_game_prize(uuid,text,text,integer)'::regprocedure) INTO original;
 changed:=replace(original,'BEGIN', 'BEGIN
  IF NOT public.game_has_real_prizes(_game) THEN RETURN NULL; END IF;
  PERFORM 1 FROM public.game_schedules WHERE game=_game AND reward_mode=''real'' FOR SHARE;
  IF NOT FOUND THEN RETURN NULL; END IF;');
 EXECUTE changed;
 SELECT pg_get_functiondef('public.start_racing_attempt()'::regprocedure) INTO original;
 changed:=replace(original,'INSERT INTO public.racing_attempts(user_id, last_started_at) VALUES(uid, now())', 'INSERT INTO public.racing_attempts(user_id, last_started_at, real_prizes) VALUES(uid, now(), public.game_has_real_prizes(''diamond-racing''))');
 -- Older deployed formatting includes spaces; accept both without changing logic.
 IF changed=original THEN changed:=replace(original,'INSERT INTO public.racing_attempts(user_id, last_started_at) VALUES (uid, now())', 'INSERT INTO public.racing_attempts(user_id, last_started_at, real_prizes) VALUES (uid, now(), public.game_has_real_prizes(''diamond-racing''))'); END IF;
 changed:=replace(changed,'last_started_at = now();','last_started_at = now(), real_prizes = EXCLUDED.real_prizes;');
 IF changed=original OR position('EXCLUDED.real_prizes' in changed)=0 THEN RAISE EXCEPTION 'Race snapshot insertion failed'; END IF;
 EXECUTE changed;
 SELECT pg_get_functiondef('public.report_racing_prize(integer)'::regprocedure) INTO original;
 changed:=replace(original,'IF _collected IS NULL', 'IF NOT public.game_has_real_prizes(''diamond-racing'') OR NOT EXISTS(SELECT 1 FROM public.racing_attempts WHERE user_id=u AND real_prizes) THEN RETURN jsonb_build_object(''recorded'',false,''test'',true); END IF;
  IF _collected IS NULL');
 IF changed=original THEN RAISE EXCEPTION 'Race prize guard insertion failed'; END IF;
 EXECUTE changed;
 SELECT pg_get_functiondef('public.enqueue_wheel_reward()'::regprocedure) INTO original;
 EXECUTE replace(original,'BEGIN', 'BEGIN IF NOT public.game_has_real_prizes(''lucky-wheel'') THEN RETURN NEW; END IF;');
 SELECT pg_get_functiondef('public.record_game_play(text)'::regprocedure) INTO original;
 changed:=replace(original,'UPDATE public.game_plays SET last_broadcast_at', 'IF NOT public.game_has_real_prizes(_game) THEN RETURN false; END IF;
 UPDATE public.game_plays SET last_broadcast_at');
 IF changed=original THEN RAISE EXCEPTION 'Game announcement guard insertion failed'; END IF;
 EXECUTE changed;
 SELECT pg_get_functiondef('public.enqueue_telegram_race_result()'::regprocedure) INTO original;
 changed:=replace(original,'INSERT INTO public.telegram_deliveries', 'IF NOT public.game_has_real_prizes(''diamond-racing'') THEN RETURN NEW; END IF;
  INSERT INTO public.telegram_deliveries');
 EXECUTE changed;
END $migration$;