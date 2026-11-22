DO $migration$ DECLARE original text; changed text; BEGIN
SELECT pg_get_functiondef('public.racing_status()'::regprocedure) INTO original;
changed:=replace(original,'''serverNow'', now()', '''realPrizes'', public.game_has_real_prizes(''diamond-racing''), ''serverNow'', now()'); EXECUTE changed;
SELECT pg_get_functiondef('public.start_racing_attempt()'::regprocedure) INTO original;
changed:=replace(original,'''allowed'', true', '''realPrizes'', public.game_has_real_prizes(''diamond-racing''), ''allowed'', true');
IF changed=original THEN RAISE EXCEPTION 'Race status insertion failed'; END IF; EXECUTE changed;
END $migration$;