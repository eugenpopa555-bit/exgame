-- Daily entry spin: one free spin per Chisinau day, one optional paid respin, tiny diamond prizes and footballer portrait boxes.
CREATE TABLE public.entry_spin_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled boolean NOT NULL DEFAULT true,
  pct_one numeric(5,2) NOT NULL DEFAULT 20,
  pct_five numeric(5,2) NOT NULL DEFAULT 5,
  pct_ten numeric(5,2) NOT NULL DEFAULT 1,
  pct_box numeric(5,2) NOT NULL DEFAULT 10,
  paid_cost integer NOT NULL DEFAULT 100 CHECK (paid_cost > 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT entry_spin_pct_range CHECK (pct_one >= 0 AND pct_five >= 0 AND pct_ten >= 0 AND pct_box >= 0 AND pct_one + pct_five + pct_ten + pct_box <= 100)
);
GRANT ALL ON public.entry_spin_settings TO service_role;
ALTER TABLE public.entry_spin_settings ENABLE ROW LEVEL SECURITY;
INSERT INTO public.entry_spin_settings (id) VALUES (1);

CREATE TABLE public.entry_spins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  day date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('free','paid')),
  outcome text NOT NULL CHECK (outcome IN ('none','d1','d5','d10','box','skip')),
  diamonds integer NOT NULL DEFAULT 0,
  cost integer NOT NULL DEFAULT 0,
  card text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, day, kind)
);
CREATE INDEX entry_spins_day_idx ON public.entry_spins (day);
GRANT SELECT ON public.entry_spins TO authenticated;
GRANT ALL ON public.entry_spins TO service_role;
ALTER TABLE public.entry_spins ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read their own entry spins" ON public.entry_spins FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE TABLE public.entry_spin_cards (
  user_id uuid NOT NULL,
  card text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, card)
);
GRANT SELECT ON public.entry_spin_cards TO authenticated;
GRANT ALL ON public.entry_spin_cards TO service_role;
ALTER TABLE public.entry_spin_cards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read their own footballer cards" ON public.entry_spin_cards FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

ALTER TABLE public.prize_wallet_ledger ADD COLUMN entry_spin_id uuid REFERENCES public.entry_spins(id);
CREATE UNIQUE INDEX prize_wallet_ledger_entry_spin_kind ON public.prize_wallet_ledger (entry_spin_id, kind) WHERE entry_spin_id IS NOT NULL;
ALTER TABLE public.prize_wallet_ledger DROP CONSTRAINT IF EXISTS prize_wallet_ledger_kind_check;
ALTER TABLE public.prize_wallet_ledger ADD CONSTRAINT prize_wallet_ledger_kind_check CHECK (kind IN ('prize','withdrawal','refund','entry_spin','entry_spin_cost'));

-- The outcome for a roll in [0,100): 10, then 5, then 1 diamond, then the box; everything else wins nothing.
CREATE FUNCTION public.entry_spin_pick(_roll numeric, _one numeric, _five numeric, _ten numeric, _box numeric) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
 SELECT CASE WHEN _roll < _ten THEN 'd10' WHEN _roll < _ten + _five THEN 'd5' WHEN _roll < _ten + _five + _one THEN 'd1' WHEN _roll < _ten + _five + _one + _box THEN 'box' ELSE 'none' END
$$;

CREATE FUNCTION public.entry_spin_status() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); s public.entry_spin_settings; today date := (now() AT TIME ZONE 'Europe/Chisinau')::date;
BEGIN
 IF me IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 SELECT * INTO s FROM public.entry_spin_settings WHERE id = 1;
 RETURN jsonb_build_object(
  'enabled', coalesce(s.enabled, false),
  'cost', coalesce(s.paid_cost, 100),
  'freeDone', EXISTS (SELECT 1 FROM public.entry_spins WHERE user_id = me AND day = today AND kind = 'free'),
  'paidDone', EXISTS (SELECT 1 FROM public.entry_spins WHERE user_id = me AND day = today AND kind = 'paid'),
  'balance', coalesce((SELECT balance FROM public.prize_wallets WHERE user_id = me), 0));
END $$;

CREATE FUNCTION public.entry_spin_take(_paid boolean) RETURNS jsonb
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
 result := public.entry_spin_pick((random() * 100)::numeric, s.pct_one, s.pct_five, s.pct_ten, s.pct_box);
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

-- Declining the paid respin is remembered for the day so the offer does not return at every entry.
CREATE FUNCTION public.entry_spin_skip() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); today date := (now() AT TIME ZONE 'Europe/Chisinau')::date;
BEGIN
 IF me IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.entry_spins WHERE user_id = me AND day = today AND kind = 'free') THEN RAISE EXCEPTION 'Free spin first'; END IF;
 INSERT INTO public.entry_spins (user_id, day, kind, outcome) VALUES (me, today, 'paid', 'skip') ON CONFLICT DO NOTHING;
END $$;

-- A footballer portrait can be worn only by a player who received it from a box.
CREATE FUNCTION public.guard_football_avatar() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 IF NEW.avatar_url LIKE 'football-card:%' AND NEW.avatar_url IS DISTINCT FROM OLD.avatar_url
  AND NOT EXISTS (SELECT 1 FROM public.entry_spin_cards c WHERE c.user_id = NEW.id AND c.card = substr(NEW.avatar_url, 15)) THEN
  RAISE EXCEPTION 'Card not owned';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_football_avatar BEFORE UPDATE OF avatar_url ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_football_avatar();

REVOKE EXECUTE ON FUNCTION public.entry_spin_status(), public.entry_spin_take(boolean), public.entry_spin_skip(), public.guard_football_avatar() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.entry_spin_status(), public.entry_spin_take(boolean), public.entry_spin_skip() TO authenticated, service_role;
