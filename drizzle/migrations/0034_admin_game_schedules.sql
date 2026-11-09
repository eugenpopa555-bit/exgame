CREATE TABLE public.game_schedules (
  game text PRIMARY KEY CHECK (game IN ('diamond-racing','lucky-wheel')),
  enabled boolean NOT NULL DEFAULT true,
  mode text NOT NULL DEFAULT 'daily' CHECK (mode IN ('daily','unlimited')),
  always_open boolean NOT NULL DEFAULT true,
  open_from time NOT NULL DEFAULT '00:00',
  open_until time NOT NULL DEFAULT '23:59',
  days smallint[] NOT NULL DEFAULT '{1,2,3,4,5,6,7}',
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.game_schedules TO anon, authenticated;
GRANT UPDATE ON public.game_schedules TO authenticated;
GRANT ALL ON public.game_schedules TO service_role;
ALTER TABLE public.game_schedules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "schedules readable" ON public.game_schedules FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "admin edits schedules" ON public.game_schedules FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'superadmin')) WITH CHECK (public.has_role(auth.uid(),'superadmin'));
INSERT INTO public.game_schedules(game) VALUES ('diamond-racing'),('lucky-wheel');

CREATE OR REPLACE FUNCTION public.game_is_open(_game text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT enabled AND (always_open OR (
      extract(isodow FROM (now() AT TIME ZONE 'Europe/Chisinau'))::smallint = ANY(days)
      AND CASE WHEN open_from <= open_until
        THEN (now() AT TIME ZONE 'Europe/Chisinau')::time BETWEEN open_from AND open_until
        ELSE (now() AT TIME ZONE 'Europe/Chisinau')::time >= open_from OR (now() AT TIME ZONE 'Europe/Chisinau')::time <= open_until END))
    FROM public.game_schedules WHERE game = _game), true);
$$;
CREATE OR REPLACE FUNCTION public.game_is_unlimited(_game text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT mode = 'unlimited' FROM public.game_schedules WHERE game = _game), false);
$$;

CREATE OR REPLACE FUNCTION public.racing_status() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('serverNow', now(), 'closed', NOT public.game_is_open('diamond-racing'), 'nextAt',
    CASE WHEN public.game_is_unlimited('diamond-racing') THEN NULL ELSE
    (SELECT CASE WHEN last_started_at + interval '24 hours' > now() THEN last_started_at + interval '24 hours' END FROM public.racing_attempts WHERE user_id = auth.uid()) END);
$$;

CREATE OR REPLACE FUNCTION public.start_racing_attempt() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); last timestamptz; unl boolean := public.game_is_unlimited('diamond-racing');
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  IF NOT public.game_is_open('diamond-racing') THEN
    RETURN jsonb_build_object('allowed', false, 'closed', true, 'serverNow', now(), 'nextAt', NULL);
  END IF;
  SELECT last_started_at INTO last FROM public.racing_attempts WHERE user_id = uid FOR UPDATE;
  IF NOT unl AND last IS NOT NULL AND last + interval '24 hours' > now() THEN
    RETURN jsonb_build_object('allowed', false, 'serverNow', now(), 'nextAt', last + interval '24 hours');
  END IF;
  INSERT INTO public.racing_attempts(user_id, last_started_at) VALUES (uid, now())
    ON CONFLICT (user_id) DO UPDATE SET last_started_at = now();
  RETURN jsonb_build_object('allowed', true, 'serverNow', now(), 'nextAt', CASE WHEN unl THEN NULL ELSE now() + interval '24 hours' END);
END $$;

CREATE OR REPLACE FUNCTION public.lucky_wheel_status() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid(); s public.lucky_wheel_spins%ROWTYPE; n timestamptz := clock_timestamp();
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 SELECT * INTO s FROM public.lucky_wheel_spins WHERE user_id = u;
 RETURN jsonb_build_object('serverNow',n,'closed',NOT public.game_is_open('lucky-wheel'),'nextAt',CASE WHEN public.game_is_unlimited('lucky-wheel') OR s.spun_at + interval '24 hours' <= n THEN NULL ELSE s.spun_at + interval '24 hours' END,'segment',s.segment,'diamonds',s.diamonds,'prizesAvailable',false);
END; $$;

CREATE OR REPLACE FUNCTION public.spin_lucky_wheel() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid(); s public.lucky_wheel_spins%ROWTYPE; n timestamptz; r double precision; seg integer; prize integer; unl boolean := public.game_is_unlimited('lucky-wheel');
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(u::text, 7319));
 n := clock_timestamp();
 SELECT * INTO s FROM public.lucky_wheel_spins WHERE user_id = u;
 IF NOT public.game_is_open('lucky-wheel') THEN
  RETURN jsonb_build_object('spun',false,'closed',true,'serverNow',n,'nextAt',NULL,'segment',s.segment,'diamonds',s.diamonds,'prizesAvailable',false);
 END IF;
 IF NOT unl AND s.spun_at IS NOT NULL AND n < s.spun_at + interval '24 hours' THEN
  RETURN jsonb_build_object('spun',false,'serverNow',n,'nextAt',s.spun_at + interval '24 hours','segment',s.segment,'diamonds',s.diamonds,'prizesAvailable',false);
 END IF;
 r := random();
 IF r < 0.0001 THEN seg := 6; prize := 2000;
 ELSIF r < 0.0005 THEN seg := 4; prize := 1000;
 ELSIF r < 0.002 THEN seg := 2; prize := 500;
 ELSIF r < 0.01 THEN seg := 0; prize := 100;
 ELSE seg := (ARRAY[1,3,5,7])[1 + floor(random()*4)::integer]; prize := 0;
 END IF;
 INSERT INTO public.lucky_wheel_spins(user_id,spun_at,segment,diamonds) VALUES(u,n,seg,prize)
 ON CONFLICT(user_id) DO UPDATE SET spun_at=EXCLUDED.spun_at, segment=EXCLUDED.segment, diamonds=EXCLUDED.diamonds;
 RETURN jsonb_build_object('spun',true,'serverNow',n,'nextAt',CASE WHEN unl THEN NULL ELSE n + interval '24 hours' END,'segment',seg,'diamonds',prize,'prizesAvailable',false);
END; $$;
REVOKE ALL ON FUNCTION public.game_is_open(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.game_is_unlimited(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.game_is_open(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.game_is_unlimited(text) TO anon, authenticated;