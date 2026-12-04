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
   -- Owner gift: the named account wins it on its next spin, once per gift.
   SELECT g.* INTO gift FROM public.wheel_gifts g WHERE g.ff_uid = my_uid AND g.claimed_at IS NULL FOR UPDATE;
   IF gift.ff_uid IS NOT NULL THEN
     UPDATE public.wheel_gifts SET claimed_by = u, claimed_at = n WHERE ff_uid = gift.ff_uid;
     IF gift.diamonds = 110 THEN seg := 0; prize := 100; ELSE seg := 2; prize := 500; END IF;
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
 INSERT INTO public.lucky_wheel_spins(user_id,spun_at,segment,diamonds) VALUES(u,n,seg,prize)
 ON CONFLICT(user_id) DO UPDATE SET spun_at=EXCLUDED.spun_at, segment=EXCLUDED.segment, diamonds=EXCLUDED.diamonds;
 RETURN jsonb_build_object('spun',true,'serverNow',n,'nextAt',CASE WHEN unl THEN NULL ELSE n + interval '24 hours' END,'segment',seg,'diamonds',prize,'prizesAvailable',prize > 0);
END $function$;

CREATE OR REPLACE FUNCTION public.admin_wheel_reset(_admin uuid, _target uuid, _notify boolean, _event uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE n timestamptz := clock_timestamp(); changed integer; nid uuid;
  ro text := '🎡 Roata norocului a fost resetată! Poți învârti încă o dată chiar acum.';
  ru text := '🎡 Колесо удачи сброшено! Можешь крутить ещё раз прямо сейчас.';
BEGIN
 IF NOT public.has_role(_admin,'superadmin') OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_admin AND NOT banned) THEN RAISE EXCEPTION 'Forbidden'; END IF;
 IF _target IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_target AND NOT banned) THEN RAISE EXCEPTION 'Player not found'; END IF;
 -- The last result stays; only the waiting time is cleared.
 UPDATE public.lucky_wheel_spins SET spun_at = n - interval '24 hours 1 second'
  WHERE spun_at > n - interval '24 hours' AND (_target IS NULL OR user_id = _target);
 GET DIAGNOSTICS changed = ROW_COUNT;
 INSERT INTO public.audit_logs(admin_id,action,target,details) VALUES(_admin,'wheel_reset',coalesce(_target::text,'all'),jsonb_build_object('reset',changed,'notify',_notify));
 IF _notify AND _target IS NULL THEN
   PERFORM public.send_global_announcement_with_link(ro, ru, _event, _admin);
 ELSIF _notify THEN
   INSERT INTO public.notifications(user_id,type,actor_name,body_ro,body_ru) VALUES(_target,'global_announcement','EX GAMING',ro,ru) RETURNING id INTO nid;
   INSERT INTO public.push_deliveries(event_key,token,user_id,kind,body_ro,body_ru)
   SELECT 'global:'||_event,d.token,d.user_id,'global',ro,ru FROM public.push_devices d WHERE d.user_id=_target ON CONFLICT DO NOTHING;
 END IF;
 RETURN jsonb_build_object('reset',changed);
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
 IF _diamonds NOT IN (0,110,572) THEN RAISE EXCEPTION 'Invalid prize'; END IF;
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

REVOKE ALL ON FUNCTION public.admin_wheel_reset(uuid,uuid,boolean,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_wheel_gift(uuid,uuid,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_wheel_reset(uuid,uuid,boolean,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_wheel_gift(uuid,uuid,integer) TO service_role;