CREATE TABLE public.wheel_gifts (
  ff_uid text PRIMARY KEY,
  diamonds integer NOT NULL CHECK (diamonds IN (110, 572)),
  created_at timestamptz NOT NULL DEFAULT now(),
  claimed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  claimed_at timestamptz
);
CREATE INDEX wheel_gifts_claimed_by_idx ON public.wheel_gifts (claimed_by);
GRANT SELECT ON public.wheel_gifts TO authenticated;
GRANT ALL ON public.wheel_gifts TO service_role;
ALTER TABLE public.wheel_gifts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Superadmin reads wheel gifts" ON public.wheel_gifts FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'superadmin'::public.app_role)));

INSERT INTO public.wheel_gifts (ff_uid, diamonds) VALUES
  ('8373609856', 572),
  ('8364252285', 572);

CREATE OR REPLACE FUNCTION public.spin_lucky_wheel()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE u uuid := auth.uid(); s public.lucky_wheel_spins%ROWTYPE; n timestamptz; seg integer; prize integer := 0; unl boolean := public.game_is_unlimited('lucky-wheel'); selected_slot public.wheel_prize_slots%ROWTYPE; d date := public.activity_today(); hr integer; my_uid text; gift public.wheel_gifts%ROWTYPE;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 PERFORM 1 FROM public.game_schedules WHERE game='lucky-wheel' FOR SHARE;
 PERFORM pg_advisory_xact_lock(hashtextextended(u::text, 7319));
 n := clock_timestamp();
 SELECT * INTO s FROM public.lucky_wheel_spins WHERE user_id = u;
 IF NOT public.game_is_open('lucky-wheel') THEN
  RETURN jsonb_build_object('spun',false,'closed',true,'serverNow',n,'nextAt',NULL,'segment',s.segment,'diamonds',s.diamonds,'prizesAvailable',false);
 END IF;
 IF NOT unl AND s.spun_at IS NOT NULL AND n < s.spun_at + interval '24 hours' THEN
  RETURN jsonb_build_object('spun',false,'serverNow',n,'nextAt',s.spun_at + interval '24 hours','segment',s.segment,'diamonds',s.diamonds,'prizesAvailable',false);
 END IF;
 seg := (ARRAY[1,3,5,7])[1 + floor(random()*4)::integer];
 hr := extract(hour FROM n AT TIME ZONE 'Europe/Chisinau')::integer;
 SELECT ff_uid INTO my_uid FROM public.profiles WHERE id = u AND ff_uid IS NOT NULL AND NOT banned;
 IF public.game_has_real_prizes('lucky-wheel') AND my_uid IS NOT NULL THEN
   -- Owner gift: the named account wins it on its next spin, once.
   SELECT g.* INTO gift FROM public.wheel_gifts g WHERE g.ff_uid = my_uid AND g.claimed_at IS NULL FOR UPDATE;
   IF gift.ff_uid IS NOT NULL THEN
     UPDATE public.wheel_gifts SET claimed_by = u, claimed_at = n WHERE ff_uid = gift.ff_uid;
     IF gift.diamonds = 110 THEN seg := 0; prize := 100; ELSE seg := 2; prize := 500; END IF;
     PERFORM public.record_game_prize(u, 'lucky-wheel', 'wheel-gift:' || gift.ff_uid, gift.diamonds);
   ELSIF NOT EXISTS (SELECT 1 FROM public.wheel_prize_slots WHERE day = d AND winner_id = u) THEN
     PERFORM pg_advisory_xact_lock(hashtextextended('wheel-slots:' || d::text, 7319));
     SELECT w.* INTO selected_slot FROM public.wheel_prize_slots w WHERE w.day = d AND w.winner_id IS NULL ORDER BY w.diamonds, w.slot LIMIT 1;
     IF selected_slot.day IS NOT NULL AND (random() < 0.3 OR hr >= 18) THEN
       UPDATE public.wheel_prize_slots SET winner_id = u, won_at = n WHERE wheel_prize_slots.day = selected_slot.day AND wheel_prize_slots.slot = selected_slot.slot;
       IF selected_slot.diamonds = 110 THEN seg := 0; prize := 100; ELSE seg := 2; prize := 500; END IF;
       PERFORM public.record_game_prize(u, 'lucky-wheel', 'wheel-slot:' || selected_slot.day::text || ':' || selected_slot.slot, selected_slot.diamonds);
     END IF;
   END IF;
 END IF;
 INSERT INTO public.lucky_wheel_spins(user_id,spun_at,segment,diamonds) VALUES(u,n,seg,prize)
 ON CONFLICT(user_id) DO UPDATE SET spun_at=EXCLUDED.spun_at, segment=EXCLUDED.segment, diamonds=EXCLUDED.diamonds;
 RETURN jsonb_build_object('spun',true,'serverNow',n,'nextAt',CASE WHEN unl THEN NULL ELSE n + interval '24 hours' END,'segment',seg,'diamonds',prize,'prizesAvailable',prize > 0);
END $function$;