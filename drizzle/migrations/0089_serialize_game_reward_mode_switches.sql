DO $migration$ DECLARE original text; changed text; BEGIN
SELECT pg_get_functiondef('public.spin_lucky_wheel()'::regprocedure) INTO original;
changed:=replace(original,'PERFORM pg_advisory_xact_lock(hashtextextended(u::text, 7319));','PERFORM 1 FROM public.game_schedules WHERE game=''lucky-wheel'' FOR SHARE;
 PERFORM pg_advisory_xact_lock(hashtextextended(u::text, 7319));');
IF changed=original THEN RAISE EXCEPTION 'Wheel schedule lock insertion failed'; END IF; EXECUTE changed;
SELECT pg_get_functiondef('public.start_racing_attempt()'::regprocedure) INTO original;
changed:=replace(original,'IF NOT public.game_is_open', 'PERFORM 1 FROM public.game_schedules WHERE game=''diamond-racing'' FOR SHARE;
  IF NOT public.game_is_open'); EXECUTE changed;
SELECT pg_get_functiondef('public.spin_reward_wheel()'::regprocedure) INTO original;
changed:=replace(original,'''prizesAvailable'', COALESCE', '''rewardMode'', CASE WHEN public.game_has_real_prizes(''lucky-wheel'') THEN ''real'' ELSE ''test'' END, ''prizesAvailable'', COALESCE');
IF changed=original THEN RAISE EXCEPTION 'Spin reward mode insertion failed'; END IF; EXECUTE changed;
END $migration$;