ALTER TABLE public.lucky_wheel_spins DROP CONSTRAINT lucky_wheel_spins_diamonds_check;
ALTER TABLE public.lucky_wheel_spins ADD CONSTRAINT lucky_wheel_spins_diamonds_check CHECK (diamonds IN (0,100,500,1000,2000));
CREATE OR REPLACE FUNCTION public.spin_lucky_wheel() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
 IF r < 0.0001 THEN seg := 6; prize := 2000;
 ELSIF r < 0.0005 THEN seg := 4; prize := 1000;
 ELSIF r < 0.002 THEN seg := 2; prize := 500;
 ELSIF r < 0.01 THEN seg := 0; prize := 100;
 ELSE seg := (ARRAY[1,3,5,7])[1 + floor(random()*4)::integer]; prize := 0;
 END IF;
 INSERT INTO public.lucky_wheel_spins(user_id,spun_at,segment,diamonds) VALUES(u,n,seg,prize)
 ON CONFLICT(user_id) DO UPDATE SET spun_at=EXCLUDED.spun_at, segment=EXCLUDED.segment, diamonds=EXCLUDED.diamonds;
 RETURN jsonb_build_object('spun',true,'serverNow',n,'nextAt',n + interval '24 hours','segment',seg,'diamonds',prize,'prizesAvailable',false);
END; $$;
REVOKE ALL ON FUNCTION public.spin_lucky_wheel() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.spin_lucky_wheel() TO authenticated;