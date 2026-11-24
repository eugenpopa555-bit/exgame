DO $$
DECLARE original text; changed text;
BEGIN
  original := pg_get_functiondef('public.draughts_commit(uuid,uuid,integer,jsonb,boolean)'::regprocedure);
  changed := replace(original, E' IF _start THEN\n', E' IF _start THEN\n  IF NOT EXISTS (SELECT 1 FROM public.game_schedules WHERE game=''russian-draughts'' AND visible) THEN RETURN false; END IF;\n');
  IF changed = original THEN RAISE EXCEPTION 'Draughts start visibility guard insertion failed'; END IF;
  EXECUTE changed;
END $$;