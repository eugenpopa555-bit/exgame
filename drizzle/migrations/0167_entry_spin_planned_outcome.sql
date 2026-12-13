-- The owner can plan the next entry-spin outcome for one player (used once), for demonstrations.
CREATE TABLE public.entry_spin_planned (
  user_id uuid PRIMARY KEY,
  outcome text NOT NULL CHECK (outcome IN ('none','d1','d5','d10','box')),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.entry_spin_planned TO service_role;
ALTER TABLE public.entry_spin_planned ENABLE ROW LEVEL SECURITY;
INSERT INTO public.entry_spin_planned (user_id, outcome) VALUES ('57b01d5b-ad96-4eb3-823c-5e2b7c0fcc39', 'box');

CREATE OR REPLACE FUNCTION public.entry_spin_take(_paid boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); s public.entry_spin_settings; today date := (now() AT TIME ZONE 'Europe/Chisinau')::date;
 result text; won integer := 0; price integer := 0; picked text; spin uuid; bal integer;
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
 DELETE FROM public.entry_spin_planned WHERE user_id = me RETURNING outcome INTO result;
 IF result IS NULL THEN result := public.entry_spin_pick((random() * 100)::numeric, s.pct_one, s.pct_five, s.pct_ten, s.pct_box); END IF;
 won := CASE result WHEN 'd1' THEN 1 WHEN 'd5' THEN 5 WHEN 'd10' THEN 10 ELSE 0 END;
 IF result = 'box' THEN
  SELECT c INTO picked FROM unnest(cards) c WHERE NOT EXISTS (SELECT 1 FROM public.entry_spin_cards o WHERE o.user_id = me AND o.card = c) ORDER BY random() LIMIT 1;
  IF picked IS NULL THEN picked := cards[1 + floor(random() * array_length(cards, 1))::integer]; END IF;
  INSERT INTO public.entry_spin_cards (user_id, card) VALUES (me, picked) ON CONFLICT DO NOTHING;
 END IF;
 INSERT INTO public.entry_spins (user_id, day, kind, outcome, diamonds, cost, card)
  VALUES (me, today, CASE WHEN coalesce(_paid, false) THEN 'paid' ELSE 'free' END, result, won, price, picked) RETURNING id INTO spin;
 IF price > 0 THEN
  UPDATE public.prize_wallets SET balance = balance - price WHERE user_id = me;
  INSERT INTO public.prize_wallet_ledger (user_id, amount, kind, entry_spin_id) VALUES (me, -price, 'entry_spin_cost', spin);
 END IF;
 IF won > 0 THEN
  INSERT INTO public.prize_wallets (user_id, balance) VALUES (me, won) ON CONFLICT (user_id) DO UPDATE SET balance = public.prize_wallets.balance + EXCLUDED.balance;
  INSERT INTO public.prize_wallet_ledger (user_id, amount, kind, entry_spin_id) VALUES (me, won, 'entry_spin', spin);
 END IF;
 RETURN jsonb_build_object('outcome', result, 'diamonds', won, 'card', picked, 'cost', price,
  'balance', coalesce((SELECT balance FROM public.prize_wallets WHERE user_id = me), 0));
END $$;

