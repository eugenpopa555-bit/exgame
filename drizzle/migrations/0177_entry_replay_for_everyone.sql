CREATE TABLE public.entry_replays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL,
  day date NOT NULL,
  spins integer NOT NULL DEFAULT 0,
  cubes integer NOT NULL DEFAULT 0,
  trainings integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.entry_replays TO service_role;
ALTER TABLE public.entry_replays ENABLE ROW LEVEL SECURITY;
CREATE INDEX entry_replays_day_idx ON public.entry_replays (day);

-- The owner sends today's entry screens to everyone again: used daily turns become gifts, so what was won stays.
CREATE FUNCTION public.admin_entry_replay(_admin uuid) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE today date := (now() AT TIME ZONE 'Europe/Chisinau')::date; spun integer; opened integer; trained integer;
 s public.entry_spin_settings; c public.ticket_cube_settings;
BEGIN
 IF _admin IS NULL OR NOT public.has_role(_admin, 'superadmin') OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _admin AND NOT banned) THEN RAISE EXCEPTION 'Forbidden'; END IF;
 -- One replay at a time, so counts and gifts are not doubled by a double press.
 PERFORM pg_advisory_xact_lock(hashtext('entry_replay'));
 WITH moved AS (UPDATE public.entry_spins SET kind = 'gift' WHERE day = today AND kind IN ('free', 'paid') RETURNING user_id)
  SELECT count(DISTINCT user_id) INTO spun FROM moved;
 WITH moved AS (UPDATE public.ticket_cube_spins SET kind = 'gift' WHERE day = today AND kind = 'daily' RETURNING user_id)
  SELECT count(*) INTO opened FROM moved;
 WITH gone AS (DELETE FROM public.reaction_trainings WHERE day = today RETURNING user_id)
  SELECT count(*) INTO trained FROM gone;
 -- Administrators skip the daily screens, so the one who asked gets a prepared turn of each, decided by the same chances.
 SELECT * INTO s FROM public.entry_spin_settings WHERE id = 1;
 IF s.id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.entry_spin_planned WHERE user_id = _admin) THEN
  INSERT INTO public.entry_spin_planned (user_id, turn, outcome)
   VALUES (_admin, 1, public.entry_spin_pick((random() * 100)::numeric, s.pct_one, s.pct_five, s.pct_ten, s.pct_box));
 END IF;
 SELECT * INTO c FROM public.ticket_cube_settings WHERE id = 1;
 IF c.id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.ticket_cube_planned WHERE user_id = _admin) THEN
  INSERT INTO public.ticket_cube_planned (user_id, turn, tickets)
   VALUES (_admin, 1, public.ticket_cube_pick((random() * 100)::numeric, c.pct_two, c.pct_three, c.pct_four, c.pct_five));
 END IF;
 INSERT INTO public.reaction_training_planned (user_id) VALUES (_admin) ON CONFLICT (user_id) DO NOTHING;
 INSERT INTO public.entry_replays (admin_id, day, spins, cubes, trainings) VALUES (_admin, today, spun, opened, trained);
 RETURN jsonb_build_object('spins', spun, 'cubes', opened, 'trainings', trained,
  'sentToday', (SELECT count(*) FROM public.entry_replays WHERE day = today));
END $function$;
REVOKE EXECUTE ON FUNCTION public.admin_entry_replay(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_entry_replay(uuid) TO service_role;