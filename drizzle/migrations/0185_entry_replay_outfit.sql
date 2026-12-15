-- Sending the entry screens again also restarts today's flame wardrobe wheel.
ALTER TABLE public.entry_replays ADD COLUMN outfits integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.admin_entry_replay(_admin uuid) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE today date := (now() AT TIME ZONE 'Europe/Chisinau')::date; spun integer; opened integer; trained integer; dressed integer;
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
 -- The flame wardrobe wheel: today's free and paid turns become gifts, so the free turn and both prices start again; garments, coins and diamonds won stay.
 WITH moved AS (UPDATE public.outfit_spins SET kind = 'gift' WHERE day = today AND kind IN ('free', 'paid') RETURNING user_id)
  SELECT count(DISTINCT user_id) INTO dressed FROM moved;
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
 INSERT INTO public.outfit_spin_planned (user_id) VALUES (_admin) ON CONFLICT (user_id) DO NOTHING;
 INSERT INTO public.entry_replays (admin_id, day, spins, cubes, trainings, outfits) VALUES (_admin, today, spun, opened, trained, dressed);
 RETURN jsonb_build_object('spins', spun, 'cubes', opened, 'trainings', trained, 'outfits', dressed,
  'sentToday', (SELECT count(*) FROM public.entry_replays WHERE day = today));
END $function$;
