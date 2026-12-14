CREATE TABLE public.reaction_trainings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  day date NOT NULL,
  hits smallint NOT NULL CHECK (hits BETWEEN 0 AND 10),
  avg_ms integer NOT NULL CHECK (avg_ms BETWEEN 0 AND 5000),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, day)
);
GRANT SELECT ON public.reaction_trainings TO authenticated;
GRANT ALL ON public.reaction_trainings TO service_role;
ALTER TABLE public.reaction_trainings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read their own reaction trainings" ON public.reaction_trainings FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

-- Whether the caller has finished today's reaction training (Chisinau day).
CREATE FUNCTION public.reaction_training_status() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); today date := (now() AT TIME ZONE 'Europe/Chisinau')::date;
BEGIN
 IF me IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 RETURN jsonb_build_object('done', EXISTS (SELECT 1 FROM public.reaction_trainings WHERE user_id = me AND day = today));
END $$;

-- Saves the caller's own result once per day; a repeat keeps the first result. No prize depends on it.
CREATE FUNCTION public.reaction_training_finish(_hits integer, _avg_ms integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); today date := (now() AT TIME ZONE 'Europe/Chisinau')::date;
BEGIN
 IF me IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 IF _hits IS NULL OR _avg_ms IS NULL OR _hits NOT BETWEEN 0 AND 10 OR _avg_ms NOT BETWEEN 0 AND 5000 THEN RAISE EXCEPTION 'Invalid result'; END IF;
 INSERT INTO public.reaction_trainings (user_id, day, hits, avg_ms) VALUES (me, today, _hits, _avg_ms) ON CONFLICT (user_id, day) DO NOTHING;
 RETURN jsonb_build_object('done', true);
END $$;

REVOKE EXECUTE ON FUNCTION public.reaction_training_status(), public.reaction_training_finish(integer, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.reaction_training_status(), public.reaction_training_finish(integer, integer) TO authenticated, service_role;