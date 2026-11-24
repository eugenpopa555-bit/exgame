CREATE OR REPLACE FUNCTION public.game_is_open(_game text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT visible AND enabled AND (always_open OR (
      extract(isodow FROM (now() AT TIME ZONE 'Europe/Chisinau'))::smallint = ANY(days)
      AND CASE WHEN open_from <= open_until
        THEN (now() AT TIME ZONE 'Europe/Chisinau')::time BETWEEN open_from AND open_until
        ELSE (now() AT TIME ZONE 'Europe/Chisinau')::time >= open_from OR (now() AT TIME ZONE 'Europe/Chisinau')::time <= open_until END))
    FROM public.game_schedules WHERE game = _game), false);
$$;

-- Preserve each established function and its grants; only add the missing visibility guard.
DO $$
DECLARE original text; changed text; signature text;
BEGIN
  FOREACH signature IN ARRAY ARRAY['public.create_race_room()','public.invite_race_player(uuid,uuid,text)','public.respond_race_invite(uuid,boolean)','public.start_race_room(uuid)'] LOOP
    original := pg_get_functiondef(signature::regprocedure);
    IF signature = 'public.create_race_room()' THEN
      changed := replace(original, E'BEGIN\n', E'BEGIN\n  IF NOT EXISTS (SELECT 1 FROM public.game_schedules WHERE game=''diamond-racing'' AND visible) THEN RAISE EXCEPTION ''Game hidden''; END IF;\n');
    ELSIF signature = 'public.respond_race_invite(uuid,boolean)' THEN
      changed := replace(original, E'BEGIN\n', E'BEGIN\n  IF _accept AND NOT EXISTS (SELECT 1 FROM public.game_schedules WHERE game=''diamond-racing'' AND visible) THEN RETURN ''invalid''; END IF;\n');
    ELSE
      changed := replace(original, E'BEGIN\n', E'BEGIN\n  IF NOT EXISTS (SELECT 1 FROM public.game_schedules WHERE game=''diamond-racing'' AND visible) THEN RETURN ''invalid''; END IF;\n');
    END IF;
    IF changed = original THEN RAISE EXCEPTION 'Visibility guard insertion failed: %', signature; END IF;
    EXECUTE changed;
  END LOOP;

  original := pg_get_functiondef('public.record_game_play(text)'::regprocedure);
  changed := replace(original, ' INSERT INTO public.game_plays(user_id,game_id)', E' IF NOT EXISTS (SELECT 1 FROM public.game_schedules WHERE game=_game AND visible) THEN RETURN false; END IF;\n INSERT INTO public.game_plays(user_id,game_id)');
  IF changed = original THEN RAISE EXCEPTION 'Participation guard insertion failed'; END IF;
  EXECUTE changed;

  original := pg_get_functiondef('public.draughts_action(text,uuid,uuid,text)'::regprocedure);
  changed := replace(original, E'BEGIN\n', E'BEGIN\n IF _action IN (''match'',''invite'',''accept'',''ready'') AND NOT EXISTS (SELECT 1 FROM public.game_schedules WHERE game=''russian-draughts'' AND visible) THEN RAISE EXCEPTION ''Game hidden''; END IF;\n');
  IF changed = original THEN RAISE EXCEPTION 'Draughts entry guard insertion failed'; END IF;
  EXECUTE changed;

  original := pg_get_functiondef('public.enqueue_scheduled_gaming_alerts()'::regprocedure);
  changed := replace(original, 'AND h IN (9,14,21)', 'AND h IN (9,14,21) AND EXISTS (SELECT 1 FROM public.game_schedules WHERE visible)');
  IF changed = original THEN RAISE EXCEPTION 'Reminder guard insertion failed'; END IF;
  EXECUTE changed;
END $$;