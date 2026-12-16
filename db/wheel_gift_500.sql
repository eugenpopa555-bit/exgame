-- Owner-prepared wheel gifts may pay exactly 500 diamonds. The wheel still uses its existing 572 sector.
ALTER TABLE public.wheel_gifts DROP CONSTRAINT wheel_gifts_diamonds_check;
ALTER TABLE public.wheel_gifts ADD CONSTRAINT wheel_gifts_diamonds_check CHECK (diamonds IN (110, 500, 572));

-- Remember the exact prepared amount so a reload cannot turn a 500 gift into the sector's usual 572 prize.
ALTER TABLE public.lucky_wheel_spins ADD COLUMN gift_diamonds integer CHECK (gift_diamonds IN (110, 500, 572));

CREATE OR REPLACE FUNCTION public.lucky_wheel_status()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE u uuid := auth.uid(); s public.lucky_wheel_spins%ROWTYPE; n timestamptz := clock_timestamp();
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 SELECT * INTO s FROM public.lucky_wheel_spins WHERE user_id = u;
 RETURN jsonb_build_object('serverNow',n,'closed',NOT public.game_is_open('lucky-wheel'),'nextAt',CASE WHEN public.game_is_unlimited('lucky-wheel') OR s.spun_at + interval '24 hours' <= n THEN NULL ELSE s.spun_at + interval '24 hours' END,'segment',s.segment,'diamonds',s.diamonds,'giftDiamonds',s.gift_diamonds,'prizesAvailable',false);
END; $function$;

CREATE OR REPLACE FUNCTION public.spin_lucky_wheel()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE u uuid := auth.uid(); s public.lucky_wheel_spins%ROWTYPE; n timestamptz; seg integer; prize integer := 0; gift_prize integer; unl boolean := public.game_is_unlimited('lucky-wheel'); selected_slot public.wheel_prize_slots%ROWTYPE; d date := public.activity_today(); hr integer; my_uid text; gift public.wheel_gifts%ROWTYPE;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 PERFORM 1 FROM public.game_schedules WHERE game='lucky-wheel' FOR SHARE;
 PERFORM pg_advisory_xact_lock(hashtextextended(u::text, 7319));
 n := clock_timestamp();
 SELECT * INTO s FROM public.lucky_wheel_spins WHERE user_id = u;
 IF NOT public.game_is_open('lucky-wheel') THEN
  RETURN jsonb_build_object('spun',false,'closed',true,'serverNow',n,'nextAt',NULL,'segment',s.segment,'diamonds',s.diamonds,'giftDiamonds',s.gift_diamonds,'prizesAvailable',false);
 END IF;
 IF NOT unl AND s.spun_at IS NOT NULL AND n < s.spun_at + interval '24 hours' THEN
  RETURN jsonb_build_object('spun',false,'serverNow',n,'nextAt',s.spun_at + interval '24 hours','segment',s.segment,'diamonds',s.diamonds,'giftDiamonds',s.gift_diamonds,'prizesAvailable',false);
 END IF;
 seg := (ARRAY[1,3,5,7])[1 + floor(random()*4)::integer];
 hr := extract(hour FROM n AT TIME ZONE 'Europe/Chisinau')::integer;
 SELECT ff_uid INTO my_uid FROM public.profiles WHERE id = u AND ff_uid IS NOT NULL AND NOT banned;
 IF public.game_has_real_prizes('lucky-wheel') AND my_uid IS NOT NULL THEN
   -- Owner gift: the named account wins it on its next spin, once per gift.
   SELECT g.* INTO gift FROM public.wheel_gifts g WHERE g.ff_uid = my_uid AND g.claimed_at IS NULL FOR UPDATE;
   IF gift.ff_uid IS NOT NULL THEN
     UPDATE public.wheel_gifts SET claimed_by = u, claimed_at = n WHERE ff_uid = gift.ff_uid;
     IF gift.diamonds = 110 THEN seg := 0; prize := 100; ELSE seg := 2; prize := 500; END IF;
     gift_prize := gift.diamonds;
     PERFORM public.record_game_prize(u, 'lucky-wheel', 'wheel-gift:' || gift.ff_uid || ':' || floor(extract(epoch FROM gift.created_at))::bigint, gift.diamonds);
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
 INSERT INTO public.lucky_wheel_spins(user_id,spun_at,segment,diamonds,gift_diamonds) VALUES(u,n,seg,prize,gift_prize)
 ON CONFLICT(user_id) DO UPDATE SET spun_at=EXCLUDED.spun_at, segment=EXCLUDED.segment, diamonds=EXCLUDED.diamonds, gift_diamonds=EXCLUDED.gift_diamonds;
 RETURN jsonb_build_object('spun',true,'serverNow',n,'nextAt',CASE WHEN unl THEN NULL ELSE n + interval '24 hours' END,'segment',seg,'diamonds',prize,'giftDiamonds',gift_prize,'prizesAvailable',prize > 0);
END $function$;

CREATE OR REPLACE FUNCTION public.reward_wheel_status()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE base jsonb; prize integer;
BEGIN
 base := public.lucky_wheel_status();
 prize := COALESCE((base->>'giftDiamonds')::integer, CASE (base->>'diamonds')::integer WHEN 100 THEN 110 WHEN 500 THEN 572 WHEN 1000 THEN 1166 WHEN 2000 THEN 2398 ELSE (base->>'diamonds')::integer END);
 RETURN base || jsonb_build_object('diamonds',prize,'rewardMode', CASE WHEN public.game_has_real_prizes('lucky-wheel') THEN 'real' ELSE 'test' END, 'prizesAvailable', public.game_has_real_prizes('lucky-wheel') AND public.game_is_open('lucky-wheel') AND EXISTS(SELECT 1 FROM public.wheel_prize_slots WHERE day=public.activity_today() AND winner_id IS NULL));
END $function$;

CREATE OR REPLACE FUNCTION public.spin_reward_wheel()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE base jsonb; prize integer;
BEGIN
 IF EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND banned) THEN RAISE EXCEPTION 'Forbidden'; END IF;
 base := public.spin_lucky_wheel();
 prize := COALESCE((base->>'giftDiamonds')::integer, CASE (base->>'diamonds')::integer WHEN 100 THEN 110 WHEN 500 THEN 572 WHEN 1000 THEN 1166 WHEN 2000 THEN 2398 ELSE (base->>'diamonds')::integer END);
 RETURN base || jsonb_build_object('diamonds', prize, 'rewardMode', CASE WHEN public.game_has_real_prizes('lucky-wheel') THEN 'real' ELSE 'test' END, 'prizesAvailable', COALESCE((base->>'spun')::boolean, false) AND COALESCE(prize,0) > 0);
END $function$;

CREATE OR REPLACE FUNCTION public.admin_wheel_gift(_admin uuid, _target uuid, _diamonds integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid text;
BEGIN
 IF NOT public.has_role(_admin,'superadmin') OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_admin AND NOT banned) THEN RAISE EXCEPTION 'Forbidden'; END IF;
 IF _diamonds NOT IN (0,110,500,572) THEN RAISE EXCEPTION 'Invalid prize'; END IF;
 SELECT ff_uid INTO uid FROM public.profiles WHERE id=_target AND NOT banned AND ff_uid IS NOT NULL;
 IF uid IS NULL THEN RAISE EXCEPTION 'Player not found'; END IF;
 IF _diamonds = 0 THEN
   DELETE FROM public.wheel_gifts WHERE ff_uid = uid AND claimed_at IS NULL;
 ELSE
   INSERT INTO public.wheel_gifts(ff_uid,diamonds) VALUES(uid,_diamonds)
   ON CONFLICT (ff_uid) DO UPDATE SET diamonds=EXCLUDED.diamonds, created_at=now(), claimed_by=NULL, claimed_at=NULL;
 END IF;
 INSERT INTO public.audit_logs(admin_id,action,target,details) VALUES(_admin,'wheel_gift',uid,jsonb_build_object('diamonds',_diamonds));
 RETURN jsonb_build_object('ff_uid',uid,'diamonds',_diamonds);
END $function$;

REVOKE ALL ON FUNCTION public.reward_wheel_status(), public.spin_reward_wheel() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reward_wheel_status(), public.spin_reward_wheel() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_wheel_gift(uuid,uuid,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_wheel_gift(uuid,uuid,integer) TO service_role;
