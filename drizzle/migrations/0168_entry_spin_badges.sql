-- Entry box: never a duplicate footballer photo; timed Verified / VIP profile badges as additional box contents.
CREATE TABLE public.player_badges (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('verified','vip')),
  expires_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind)
);
GRANT SELECT ON public.player_badges TO authenticated;
GRANT ALL ON public.player_badges TO service_role;
ALTER TABLE public.player_badges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in players read profile badges" ON public.player_badges FOR SELECT TO authenticated USING (true);

ALTER TABLE public.entry_spins ADD COLUMN badge text, ADD COLUMN badge_days integer;
ALTER TABLE public.entry_spin_planned ADD COLUMN content text CHECK (content IN ('card','verified','vip'));

CREATE OR REPLACE FUNCTION public.entry_spin_take(_paid boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); s public.entry_spin_settings; today date := (now() AT TIME ZONE 'Europe/Chisinau')::date;
 result text; want text; won integer := 0; price integer := 0; picked text; spin uuid; bal integer;
 badge text; days integer; until timestamptz; roll double precision;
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
 ELSIF EXISTS (SELECT 1 FROM public.entry_spins WHERE user_id = me AND day = today AND kind = 'free') THEN RAISE EXCEPTION 'Already spun';
 END IF;
 -- An outcome the owner planned for this player is used once instead of the roll.
 DELETE FROM public.entry_spin_planned WHERE user_id = me RETURNING outcome, content INTO result, want;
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
  VALUES (me, today, CASE WHEN coalesce(_paid, false) THEN 'paid' ELSE 'free' END, result, won, price, picked, badge, days) RETURNING id INTO spin;
 IF price > 0 THEN
  UPDATE public.prize_wallets SET balance = balance - price WHERE user_id = me;
  INSERT INTO public.prize_wallet_ledger (user_id, amount, kind, entry_spin_id) VALUES (me, -price, 'entry_spin_cost', spin);
 END IF;
 IF won > 0 THEN
  INSERT INTO public.prize_wallets (user_id, balance) VALUES (me, won) ON CONFLICT (user_id) DO UPDATE SET balance = public.prize_wallets.balance + EXCLUDED.balance;
  INSERT INTO public.prize_wallet_ledger (user_id, amount, kind, entry_spin_id) VALUES (me, won, 'entry_spin', spin);
 END IF;
 RETURN jsonb_build_object('outcome', result, 'diamonds', won, 'card', picked, 'badge', badge, 'days', days, 'badgeUntil', until, 'cost', price,
  'balance', coalesce((SELECT balance FROM public.prize_wallets WHERE user_id = me), 0));
END $$;