CREATE OR REPLACE FUNCTION public.activity_tick() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE u uuid:=auth.uid(); t timestamptz:=now(); d date:=public.activity_today(); previous timestamptz; credit integer:=0; uid text; streak integer; claim uuid;
BEGIN
 SELECT ff_uid INTO uid FROM public.profiles WHERE id=u AND NOT banned AND ff_uid IS NOT NULL;
 IF u IS NULL OR uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 INSERT INTO public.activity_presence(user_id,seen_at) VALUES(u,t) ON CONFLICT DO NOTHING;
 SELECT seen_at INTO previous FROM public.activity_presence WHERE user_id=u FOR UPDATE;
 IF d>='2026-11-18' AND t-previous BETWEEN interval '10 seconds' AND interval '25 seconds' AND (previous AT TIME ZONE 'Europe/Chisinau')::date=d THEN credit:=floor(extract(epoch FROM t-previous)); END IF;
 IF t-previous>=interval '10 seconds' THEN UPDATE public.activity_presence SET seen_at=t WHERE user_id=u; END IF;
 IF d>='2026-11-18' THEN INSERT INTO public.activity_days(user_id,day,seconds) VALUES(u,d,credit) ON CONFLICT(user_id,day) DO UPDATE SET seconds=least(300,activity_days.seconds+credit); END IF;
 streak:=public.activity_streak(u);
 -- The seventh active day records the single lifetime reward at once, so a later missed day cannot lose it.
 IF streak>=7 AND NOT EXISTS(SELECT 1 FROM public.activity_claims WHERE user_id=u) THEN
  INSERT INTO public.activity_claims(user_id,ff_uid) VALUES(u,uid) ON CONFLICT (user_id) DO NOTHING RETURNING id INTO claim;
  IF claim IS NOT NULL THEN INSERT INTO public.activity_audit(actor_id,claim_id,action) VALUES(u,claim,'requested'); END IF;
 END IF;
 RETURN jsonb_build_object('today',d,'streak',streak,'seconds',coalesce((SELECT seconds FROM public.activity_days WHERE user_id=u AND day=d),0));
END $$;