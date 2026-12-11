-- Solo EX DIAMOND RACING pays again, but only from the server's own replay of the recorded race.
CREATE TABLE public.racing_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  seed integer NOT NULL,
  real_prizes boolean NOT NULL DEFAULT false,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  collected integer,
  sim_ms integer,
  verified boolean
);
CREATE INDEX racing_sessions_user_started ON public.racing_sessions(user_id, started_at DESC);
GRANT SELECT ON public.racing_sessions TO authenticated;
GRANT ALL ON public.racing_sessions TO service_role;
ALTER TABLE public.racing_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read own racing sessions" ON public.racing_sessions FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.racing_status() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 SELECT jsonb_build_object('realPrizes',public.game_has_real_prizes('diamond-racing'),'serverNow',now(),'closed',NOT public.game_is_open('diamond-racing'),'nextAt',CASE WHEN public.game_is_unlimited('diamond-racing') THEN NULL ELSE (SELECT CASE WHEN last_started_at+interval '24 hours'>now() THEN last_started_at+interval '24 hours' END FROM public.racing_attempts WHERE user_id=auth.uid()) END)
$$;

CREATE OR REPLACE FUNCTION public.start_racing_attempt() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid:=auth.uid(); last timestamptz; unl boolean:=public.game_is_unlimited('diamond-racing'); is_real boolean; sid uuid; sd integer;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
 PERFORM 1 FROM public.game_schedules WHERE game='diamond-racing' FOR SHARE;
 IF NOT public.game_is_open('diamond-racing') OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=uid AND NOT banned) THEN RETURN jsonb_build_object('allowed',false,'closed',true,'realPrizes',false,'serverNow',now(),'nextAt',NULL); END IF;
 -- One start at a time per player, so two taps cannot open two races.
 PERFORM pg_advisory_xact_lock(hashtext('racing:'||uid::text));
 SELECT last_started_at INTO last FROM public.racing_attempts WHERE user_id=uid FOR UPDATE;
 IF NOT unl AND last IS NOT NULL AND last+interval '24 hours'>now() THEN RETURN jsonb_build_object('allowed',false,'realPrizes',false,'serverNow',now(),'nextAt',last+interval '24 hours'); END IF;
 -- Eligibility is fixed when the race starts; a later switch to real cannot promote a practice race.
 is_real:=public.game_has_real_prizes('diamond-racing') AND EXISTS (SELECT 1 FROM public.profiles WHERE id=uid AND ff_uid IS NOT NULL);
 sd:=floor(random()*2147483647)::integer;
 INSERT INTO public.racing_attempts(user_id,last_started_at,real_prizes) VALUES(uid,now(),is_real) ON CONFLICT(user_id) DO UPDATE SET last_started_at=now(),real_prizes=excluded.real_prizes;
 INSERT INTO public.racing_sessions(user_id,seed,real_prizes) VALUES(uid,sd,is_real) RETURNING id INTO sid;
 RETURN jsonb_build_object('realPrizes',is_real,'allowed',true,'id',sid,'seed',sd,'serverNow',now(),'nextAt',CASE WHEN unl THEN NULL ELSE now()+interval '24 hours' END);
END $$;
REVOKE ALL ON FUNCTION public.racing_status(), public.start_racing_attempt() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.racing_status(), public.start_racing_attempt() TO authenticated, service_role;

-- Service-only: the server replays the recorded race and passes the diamonds it counted itself
-- (0 without a finish or below the 100 minimum, -1 for a recording it could not accept).
CREATE FUNCTION public.settle_racing(_caller uuid, _session uuid, _collected integer, _ms integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE s public.racing_sessions; p public.profiles; ok boolean; won boolean := false; live boolean;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('racing:' || _caller::text));
  SELECT * INTO s FROM public.racing_sessions WHERE id = _session AND user_id = _caller FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Session unavailable'; END IF;
  live := s.real_prizes AND public.game_has_real_prizes('diamond-racing');
  IF s.finished_at IS NOT NULL THEN
    RETURN jsonb_build_object('collected', coalesce(s.collected, 0), 'verified', coalesce(s.verified, false), 'test', NOT s.real_prizes,
      'prize', EXISTS (SELECT 1 FROM public.game_prizes WHERE source_key = 'race:' || s.id::text));
  END IF;
  -- A race cannot hold more driving time than the time that really passed since its start.
  ok := _collected BETWEEN 0 AND 160 AND _ms >= 0
    AND _ms::numeric * 0.97 <= extract(epoch FROM now() - s.started_at) * 1000 + 2000
    AND now() - s.started_at < interval '2 hours';
  UPDATE public.racing_sessions SET finished_at = now(), sim_ms = _ms, verified = ok, collected = CASE WHEN ok THEN _collected ELSE 0 END WHERE id = s.id;
  IF ok AND _collected >= 100 AND live THEN
    SELECT * INTO p FROM public.profiles WHERE id = _caller AND NOT banned AND ff_uid IS NOT NULL;
    IF p.id IS NOT NULL AND (public.game_is_unlimited('diamond-racing') OR NOT EXISTS (SELECT 1 FROM public.game_prizes WHERE user_id = _caller AND game = 'diamond-racing' AND created_at > now() - interval '24 hours')) THEN
      INSERT INTO public.game_prizes(user_id, game, source_key, diamonds, ff_uid, nickname)
      VALUES (_caller, 'diamond-racing', 'race:' || s.id::text, _collected, p.ff_uid, p.ff_nickname);
      won := true;
    END IF;
  END IF;
  RETURN jsonb_build_object('collected', CASE WHEN ok THEN _collected ELSE 0 END, 'verified', ok, 'test', NOT live, 'prize', won);
END $$;
REVOKE ALL ON FUNCTION public.settle_racing(uuid, uuid, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_racing(uuid, uuid, integer, integer) TO service_role;
