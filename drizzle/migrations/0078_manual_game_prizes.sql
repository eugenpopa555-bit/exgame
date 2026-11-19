CREATE TABLE public.game_prizes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game text NOT NULL CHECK (game IN ('lucky-wheel','diamond-racing')),
  source_key text NOT NULL UNIQUE,
  diamonds integer NOT NULL CHECK (diamonds BETWEEN 1 AND 5000),
  ff_uid text,
  nickname text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','delivered')),
  delivered_at timestamptz,
  delivered_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.game_prizes TO authenticated;
GRANT ALL ON public.game_prizes TO service_role;
ALTER TABLE public.game_prizes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own or superadmin prizes" ON public.game_prizes FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'superadmin'));

CREATE TABLE public.wheel_prize_slots (
  day date NOT NULL,
  slot integer NOT NULL,
  diamonds integer NOT NULL CHECK (diamonds IN (110,572)),
  winner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  won_at timestamptz,
  PRIMARY KEY (day, slot)
);
GRANT SELECT ON public.wheel_prize_slots TO authenticated;
GRANT ALL ON public.wheel_prize_slots TO service_role;
ALTER TABLE public.wheel_prize_slots ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Superadmin reads wheel slots" ON public.wheel_prize_slots FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'superadmin'));

CREATE OR REPLACE FUNCTION public.record_game_prize(_user uuid, _game text, _source text, _diamonds integer)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.profiles; pid uuid; gname_ro text; gname_ru text; nick text;
BEGIN
  SELECT * INTO p FROM public.profiles WHERE id = _user;
  nick := COALESCE(NULLIF(p.ff_nickname,''), p.ff_uid, 'Jucător');
  INSERT INTO public.game_prizes(user_id, game, source_key, diamonds, ff_uid, nickname)
  VALUES (_user, _game, _source, _diamonds, p.ff_uid, p.ff_nickname)
  ON CONFLICT (source_key) DO NOTHING RETURNING id INTO pid;
  IF pid IS NULL THEN RETURN NULL; END IF;
  gname_ro := CASE _game WHEN 'lucky-wheel' THEN 'Roata norocului' ELSE 'EX Diamond Racing' END;
  gname_ru := CASE _game WHEN 'lucky-wheel' THEN 'Колесо удачи' ELSE 'EX Diamond Racing' END;
  INSERT INTO public.telegram_deliveries(user_id, chat_id, event_key, body_ro, body_ru, image_path, destination_path)
  SELECT l.user_id, l.chat_id, 'game-prize:' || pid::text,
    CASE WHEN l.user_id = _user
      THEN '🎉 Felicitări! Ai câștigat ' || _diamonds || ' 💎 la ' || gname_ro || '! Administratorul EX GAMING îți va trimite diamantele pe ID-ul tău Free Fire.'
      ELSE '🏆 ' || nick || ' a câștigat ' || _diamonds || ' 💎 la ' || gname_ro || '! Intră și tu în EX GAMING și încearcă-ți norocul.' END,
    CASE WHEN l.user_id = _user
      THEN '🎉 Поздравляем! Ты выиграл ' || _diamonds || ' 💎 в игре ' || gname_ru || '! Администратор EX GAMING отправит алмазы на твой Free Fire ID.'
      ELSE '🏆 ' || nick || ' выиграл ' || _diamonds || ' 💎 в игре ' || gname_ru || '! Заходи в EX GAMING и испытай удачу.' END,
    'https://exgame.app/api/public/prize-image/' || pid::text, '/gaming'
  FROM public.telegram_links l JOIN public.profiles q ON q.id = l.user_id AND NOT q.banned
  ON CONFLICT (user_id, event_key) DO NOTHING;
  RETURN pid;
END $$;
REVOKE ALL ON FUNCTION public.record_game_prize(uuid, text, text, integer) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.spin_lucky_wheel()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid(); s public.lucky_wheel_spins%ROWTYPE; n timestamptz; seg integer; prize integer := 0; unl boolean := public.game_is_unlimited('lucky-wheel'); slot public.wheel_prize_slots%ROWTYPE; d date := public.activity_today(); hr integer;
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
 seg := (ARRAY[1,3,5,7])[1 + floor(random()*4)::integer];
 hr := extract(hour FROM n AT TIME ZONE 'Europe/Chisinau')::integer;
 IF EXISTS (SELECT 1 FROM public.profiles WHERE id = u AND ff_uid IS NOT NULL AND NOT banned)
    AND NOT EXISTS (SELECT 1 FROM public.wheel_prize_slots WHERE day = d AND winner_id = u) THEN
   PERFORM pg_advisory_xact_lock(hashtextextended('wheel-slots:' || d::text, 7319));
   SELECT * INTO slot FROM public.wheel_prize_slots WHERE day = d AND winner_id IS NULL ORDER BY diamonds, slot LIMIT 1;
   IF slot.day IS NOT NULL AND (random() < 0.3 OR hr >= 18) THEN
     UPDATE public.wheel_prize_slots SET winner_id = u, won_at = n WHERE day = slot.day AND slot = slot.slot;
     IF slot.diamonds = 110 THEN seg := 0; prize := 100; ELSE seg := 2; prize := 500; END IF;
     PERFORM public.record_game_prize(u, 'lucky-wheel', 'wheel-slot:' || slot.day::text || ':' || slot.slot, slot.diamonds);
   END IF;
 END IF;
 INSERT INTO public.lucky_wheel_spins(user_id,spun_at,segment,diamonds) VALUES(u,n,seg,prize)
 ON CONFLICT(user_id) DO UPDATE SET spun_at=EXCLUDED.spun_at, segment=EXCLUDED.segment, diamonds=EXCLUDED.diamonds;
 RETURN jsonb_build_object('spun',true,'serverNow',n,'nextAt',CASE WHEN unl THEN NULL ELSE n + interval '24 hours' END,'segment',seg,'diamonds',prize,'prizesAvailable',prize > 0);
END $$;

CREATE OR REPLACE FUNCTION public.spin_reward_wheel()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE base jsonb; prize integer;
BEGIN
 IF EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND banned) THEN RAISE EXCEPTION 'Forbidden'; END IF;
 base := public.spin_lucky_wheel();
 prize := CASE (base->>'diamonds')::integer WHEN 100 THEN 110 WHEN 500 THEN 572 WHEN 1000 THEN 1166 WHEN 2000 THEN 2398 ELSE (base->>'diamonds')::integer END;
 RETURN base || jsonb_build_object('diamonds', prize, 'prizesAvailable', COALESCE((base->>'spun')::boolean, false) AND COALESCE(prize,0) > 0);
END $$;

CREATE OR REPLACE FUNCTION public.report_racing_prize(_collected integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid(); last timestamptz; pid uuid;
BEGIN
  IF u IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF _collected IS NULL OR _collected < 100 OR _collected > 160 THEN RETURN jsonb_build_object('recorded', false); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = u AND ff_uid IS NOT NULL AND NOT banned) THEN RETURN jsonb_build_object('recorded', false); END IF;
  SELECT last_started_at INTO last FROM public.racing_attempts WHERE user_id = u FOR UPDATE;
  IF last IS NULL OR now() < last + interval '50 seconds' OR now() > last + interval '5 minutes' THEN
    RETURN jsonb_build_object('recorded', false);
  END IF;
  pid := public.record_game_prize(u, 'diamond-racing', 'race:' || u::text || ':' || last::text, _collected);
  RETURN jsonb_build_object('recorded', pid IS NOT NULL);
END $$;
REVOKE ALL ON FUNCTION public.report_racing_prize(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_racing_prize(integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_game_prize_delivered(_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'superadmin') THEN RAISE EXCEPTION 'Forbidden'; END IF;
  UPDATE public.game_prizes SET status = 'delivered', delivered_at = now(), delivered_by = auth.uid() WHERE id = _id AND status = 'pending';
END $$;
REVOKE ALL ON FUNCTION public.mark_game_prize_delivered(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_game_prize_delivered(uuid) TO authenticated;