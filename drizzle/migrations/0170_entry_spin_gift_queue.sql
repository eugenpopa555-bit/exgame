-- Owner-planned entry spins become a queue of gift spins: several per player, each free, usable even after today's free spin.
ALTER TABLE public.entry_spin_planned ADD COLUMN turn smallint NOT NULL DEFAULT 1;
ALTER TABLE public.entry_spin_planned DROP CONSTRAINT entry_spin_planned_pkey;
ALTER TABLE public.entry_spin_planned ADD PRIMARY KEY (user_id, turn);

ALTER TABLE public.entry_spins DROP CONSTRAINT entry_spins_kind_check;
ALTER TABLE public.entry_spins ADD CONSTRAINT entry_spins_kind_check CHECK (kind IN ('free','paid','gift'));
ALTER TABLE public.entry_spins DROP CONSTRAINT entry_spins_user_id_day_kind_key;
CREATE UNIQUE INDEX entry_spins_user_id_day_kind_key ON public.entry_spins (user_id, day, kind) WHERE kind <> 'gift';

CREATE OR REPLACE FUNCTION public.entry_spin_status() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); s public.entry_spin_settings; today date := (now() AT TIME ZONE 'Europe/Chisinau')::date;
BEGIN
 IF me IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 SELECT * INTO s FROM public.entry_spin_settings WHERE id = 1;
 RETURN jsonb_build_object(
  'enabled', coalesce(s.enabled, false),
  'cost', coalesce(s.paid_cost, 100),
  -- A waiting gift spin reopens the reel even after today's free spin.
  'freeDone', EXISTS (SELECT 1 FROM public.entry_spins WHERE user_id = me AND day = today AND kind = 'free')
   AND NOT EXISTS (SELECT 1 FROM public.entry_spin_planned WHERE user_id = me),
  'paidDone', EXISTS (SELECT 1 FROM public.entry_spins WHERE user_id = me AND day = today AND kind = 'paid'),
  'balance', coalesce((SELECT balance FROM public.prize_wallets WHERE user_id = me), 0));
END $$;

CREATE OR REPLACE FUNCTION public.entry_spin_take(_paid boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); s public.entry_spin_settings; today date := (now() AT TIME ZONE 'Europe/Chisinau')::date;
 result text; want text; won integer := 0; price integer := 0; picked text; spin uuid; bal integer;
 badge text; days integer; until timestamptz; roll double precision; gift boolean := false;
 cards text[] := ARRAY['ronaldo','messi','mbappe','neymar','haaland','modric','vinicius','salah','debruyne','lewandowski'];
BEGIN
 PERFORM 1 FROM public.profiles WHERE id = me AND NOT banned FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 SELECT * INTO s FROM public.entry_spin_settings WHERE id = 1;
 IF s.id IS NULL OR NOT s.enabled THEN RAISE EXCEPTION 'Spin closed'; END IF;
 IF coalesce(_paid, false) THEN
  IF NOT EXISTS (SELECT 1 FROM public.entry_spins WHERE user_id = me AND day = today AND kind = 'free') THEN RAISE EXCEPTION 'Free spin first'; END IF;
  IF EXISTS (SELECT 1 FROM public.entry_spins WHERE user_id = me AND day = today AND kind = 'paid') THEN RAISE EXCEPTION 'Already spun'; END IF;
  price := s.paid_cost;
  SELECT balance INTO bal FROM public.prize_wallets WHERE user_id = me FOR UPDATE;
  IF bal IS NULL OR bal < price THEN RAISE EXCEPTION 'Insufficient balance'; END IF;
 ELSE
  -- The owner's next planned outcome is used once instead of the roll.
  DELETE FROM public.entry_spin_planned p WHERE p.user_id = me AND p.turn = (SELECT min(q.turn) FROM public.entry_spin_planned q WHERE q.user_id = me)
   RETURNING p.outcome, p.content INTO result, want;
  IF EXISTS (SELECT 1 FROM public.entry_spins WHERE user_id = me AND day = today AND kind = 'free') THEN
   -- With today's free spin used, only a planned outcome grants one more spin, as a gift.
   IF result IS NULL THEN RAISE EXCEPTION 'Already spun'; END IF;
   gift := true;
  END IF;
 END IF;
 IF result IS NULL THEN result := public.entry_spin_pick((random() * 100)::numeric, s.pct_one, s.pct_five, s.pct_ten, s.pct_box); END IF;
 won := CASE result WHEN 'd1' THEN 1 WHEN 'd5' THEN 5 WHEN 'd10' THEN 10 ELSE 0 END;
 IF result = 'box' THEN
  -- Only a photo the player does not own yet can drop; otherwise the box holds a timed badge.
  SELECT c INTO picked FROM unnest(cards) c WHERE NOT EXISTS (SELECT 1 FROM public.entry_spin_cards o WHERE o.user_id = me AND o.card = c) ORDER BY random() LIMIT 1;
  IF picked IS NULL OR want IN ('verified','vip') OR (want IS NULL AND random() < 0.4) THEN
   picked := NULL; roll := random();
   IF want = 'verified' THEN badge := 'verified'; days := 5;
   ELSIF want = 'vip' THEN badge := 'vip'; days := 5;
   ELSIF roll < 0.4 THEN badge := 'verified'; days := 5;
   ELSIF roll < 0.7 THEN badge := 'vip'; days := 5;
   ELSIF roll < 0.9 THEN badge := 'vip'; days := 7;
   ELSE badge := 'verified'; days := 30;
   END IF;
   -- The same badge again extends the time left instead of being wasted.
   INSERT INTO public.player_badges (user_id, kind, expires_at) VALUES (me, badge, now() + make_interval(days => days))
    ON CONFLICT (user_id, kind) DO UPDATE SET expires_at = greatest(public.player_badges.expires_at, now()) + make_interval(days => days), updated_at = now()
    RETURNING expires_at INTO until;
  ELSE
   INSERT INTO public.entry_spin_cards (user_id, card) VALUES (me, picked);
  END IF;
 END IF;
 INSERT INTO public.entry_spins (user_id, day, kind, outcome, diamonds, cost, card, badge, badge_days)
  VALUES (me, today, CASE WHEN coalesce(_paid, false) THEN 'paid' WHEN gift THEN 'gift' ELSE 'free' END, result, won, price, picked, badge, days) RETURNING id INTO spin;
 IF price > 0 THEN
  UPDATE public.prize_wallets SET balance = balance - price WHERE user_id = me;
  INSERT INTO public.prize_wallet_ledger (user_id, amount, kind, entry_spin_id) VALUES (me, -price, 'entry_spin_cost', spin);
 END IF;
 IF won > 0 THEN
  INSERT INTO public.prize_wallets (user_id, balance) VALUES (me, won) ON CONFLICT (user_id) DO UPDATE SET balance = public.prize_wallets.balance + EXCLUDED.balance;
  INSERT INTO public.prize_wallet_ledger (user_id, amount, kind, entry_spin_id) VALUES (me, won, 'entry_spin', spin);
 END IF;
 RETURN jsonb_build_object('outcome', result, 'diamonds', won, 'card', picked, 'badge', badge, 'days', days, 'badgeUntil', until, 'cost', price,
  'balance', coalesce((SELECT balance FROM public.prize_wallets WHERE user_id = me), 0),
  'freeDone', NOT EXISTS (SELECT 1 FROM public.entry_spin_planned WHERE user_id = me));
END $$;