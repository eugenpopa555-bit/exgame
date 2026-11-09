CREATE TABLE public.racing_attempts (user_id uuid PRIMARY KEY, last_started_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.racing_attempts TO authenticated;
GRANT ALL ON public.racing_attempts TO service_role;
ALTER TABLE public.racing_attempts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own racing attempt" ON public.racing_attempts FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.racing_status() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('serverNow', now(), 'nextAt',
    (SELECT CASE WHEN last_started_at + interval '24 hours' > now() THEN last_started_at + interval '24 hours' END FROM public.racing_attempts WHERE user_id = auth.uid()));
$$;

CREATE OR REPLACE FUNCTION public.start_racing_attempt() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); last timestamptz;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  SELECT last_started_at INTO last FROM public.racing_attempts WHERE user_id = uid FOR UPDATE;
  IF last IS NOT NULL AND last + interval '24 hours' > now() THEN
    RETURN jsonb_build_object('allowed', false, 'serverNow', now(), 'nextAt', last + interval '24 hours');
  END IF;
  INSERT INTO public.racing_attempts(user_id, last_started_at) VALUES (uid, now())
    ON CONFLICT (user_id) DO UPDATE SET last_started_at = now();
  RETURN jsonb_build_object('allowed', true, 'serverNow', now(), 'nextAt', now() + interval '24 hours');
END $$;
REVOKE ALL ON FUNCTION public.racing_status() FROM public, anon;
REVOKE ALL ON FUNCTION public.start_racing_attempt() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.racing_status() TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_racing_attempt() TO authenticated;