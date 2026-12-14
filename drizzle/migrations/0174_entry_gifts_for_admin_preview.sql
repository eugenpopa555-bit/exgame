CREATE TABLE public.reaction_training_planned (
  user_id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.reaction_training_planned TO service_role;
ALTER TABLE public.reaction_training_planned ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.reaction_training_status() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); today date := (now() AT TIME ZONE 'Europe/Chisinau')::date;
BEGIN
 IF me IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 -- A waiting planned training shows it again even after today's.
 RETURN jsonb_build_object('done', EXISTS (SELECT 1 FROM public.reaction_trainings WHERE user_id = me AND day = today)
  AND NOT EXISTS (SELECT 1 FROM public.reaction_training_planned WHERE user_id = me));
END $$;

CREATE OR REPLACE FUNCTION public.reaction_training_finish(_hits integer, _avg_ms integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); today date := (now() AT TIME ZONE 'Europe/Chisinau')::date; planned boolean;
BEGIN
 IF me IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 IF _hits IS NULL OR _avg_ms IS NULL OR _hits NOT BETWEEN 0 AND 10 OR _avg_ms NOT BETWEEN 0 AND 5000 THEN RAISE EXCEPTION 'Invalid result'; END IF;
 DELETE FROM public.reaction_training_planned WHERE user_id = me;
 planned := FOUND;
 -- A planned training is a one-off preview and does not use up today's.
 IF NOT planned THEN
  INSERT INTO public.reaction_trainings (user_id, day, hits, avg_ms) VALUES (me, today, _hits, _avg_ms) ON CONFLICT (user_id, day) DO NOTHING;
 END IF;
 RETURN jsonb_build_object('done', true);
END $$;

-- Which owner-prepared one-off entry screens wait for the caller.
CREATE FUNCTION public.entry_gifts_waiting() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid();
BEGIN
 IF me IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 RETURN jsonb_build_object(
  'spin', EXISTS (SELECT 1 FROM public.entry_spin_planned WHERE user_id = me),
  'cube', EXISTS (SELECT 1 FROM public.ticket_cube_planned WHERE user_id = me),
  'training', EXISTS (SELECT 1 FROM public.reaction_training_planned WHERE user_id = me));
END $$;
REVOKE EXECUTE ON FUNCTION public.entry_gifts_waiting() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.entry_gifts_waiting() TO authenticated, service_role;