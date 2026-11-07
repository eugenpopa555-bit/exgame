CREATE TABLE public.lucky_wheel_spins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  spun_at timestamptz NOT NULL,
  segment integer NOT NULL CHECK (segment BETWEEN 0 AND 7),
  diamonds integer NOT NULL CHECK (diamonds IN (0,100,500,1000))
);
GRANT SELECT ON public.lucky_wheel_spins TO authenticated;
GRANT ALL ON public.lucky_wheel_spins TO service_role;
ALTER TABLE public.lucky_wheel_spins ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_wheel_status ON public.lucky_wheel_spins FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE FUNCTION public.lucky_wheel_status() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid(); s public.lucky_wheel_spins%ROWTYPE; n timestamptz := clock_timestamp();
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 SELECT * INTO s FROM public.lucky_wheel_spins WHERE user_id = u;
 RETURN jsonb_build_object('serverNow',n,'nextAt',s.spun_at + interval '24 hours','segment',s.segment,'diamonds',s.diamonds,'prizesAvailable',false);
END; $$;
REVOKE ALL ON FUNCTION public.lucky_wheel_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lucky_wheel_status() TO authenticated;
CREATE FUNCTION public.spin_lucky_wheel() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid(); s public.lucky_wheel_spins%ROWTYPE; n timestamptz; r double precision; seg integer; prize integer;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(u::text, 7319));
 n := clock_timestamp();
 SELECT * INTO s FROM public.lucky_wheel_spins WHERE user_id = u;
 IF s.spun_at IS NOT NULL AND n < s.spun_at + interval '24 hours' THEN
  RETURN jsonb_build_object('spun',false,'serverNow',n,'nextAt',s.spun_at + interval '24 hours','segment',s.segment,'diamonds',s.diamonds,'prizesAvailable',false);
 END IF;
 r := random();
 IF r < 0.0005 THEN seg := 4; prize := 1000;
 ELSIF r < 0.002 THEN seg := 2; prize := 500;
 ELSIF r < 0.01 THEN seg := 0; prize := 100;
 ELSE seg := (ARRAY[1,3,5,6,7])[1 + floor(random()*5)::integer]; prize := 0;
 END IF;
 INSERT INTO public.lucky_wheel_spins(user_id,spun_at,segment,diamonds) VALUES(u,n,seg,prize)
 ON CONFLICT(user_id) DO UPDATE SET spun_at=EXCLUDED.spun_at, segment=EXCLUDED.segment, diamonds=EXCLUDED.diamonds;
 RETURN jsonb_build_object('spun',true,'serverNow',n,'nextAt',n + interval '24 hours','segment',seg,'diamonds',prize,'prizesAvailable',false);
END; $$;
REVOKE ALL ON FUNCTION public.spin_lucky_wheel() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.spin_lucky_wheel() TO authenticated;