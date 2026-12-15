-- Flame wardrobe wheel at app entry: one free spin per Chisinau day, then one for 10 and one for 100 wallet diamonds.
-- Prizes are winter garments for the flame, bank coins and, rarely, 110 or 572 diamonds. The 999 cell is decoration: no outcome ever pays it.
CREATE TABLE public.outfit_spin_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled boolean NOT NULL DEFAULT true,
  pct_clothes numeric(5,2) NOT NULL DEFAULT 20,
  pct_d110 numeric(5,2) NOT NULL DEFAULT 0.3,
  pct_d572 numeric(5,2) NOT NULL DEFAULT 0.02,
  cost_second integer NOT NULL DEFAULT 10 CHECK (cost_second > 0),
  cost_third integer NOT NULL DEFAULT 100 CHECK (cost_third > 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT outfit_spin_pct_range CHECK (pct_clothes >= 0 AND pct_d110 >= 0 AND pct_d572 >= 0 AND pct_clothes + pct_d110 + pct_d572 <= 100)
);
GRANT ALL ON public.outfit_spin_settings TO service_role;
ALTER TABLE public.outfit_spin_settings ENABLE ROW LEVEL SECURITY;
INSERT INTO public.outfit_spin_settings (id) VALUES (1);

CREATE TABLE public.outfit_spins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  day date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('free','paid','gift')),
  turn smallint NOT NULL CHECK (turn BETWEEN 0 AND 3),
  outcome text NOT NULL,
  diamonds integer NOT NULL DEFAULT 0 CHECK (diamonds IN (0, 110, 572)),
  coins integer NOT NULL DEFAULT 0 CHECK (coins BETWEEN 0 AND 50),
  cost integer NOT NULL DEFAULT 0 CHECK (cost >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX outfit_spins_turn ON public.outfit_spins (user_id, day, turn) WHERE kind <> 'gift';
CREATE INDEX outfit_spins_day_idx ON public.outfit_spins (day);
GRANT SELECT ON public.outfit_spins TO authenticated;
GRANT ALL ON public.outfit_spins TO service_role;
ALTER TABLE public.outfit_spins ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read their own outfit spins" ON public.outfit_spins FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

-- Owner-prepared one-off spin, used once instead of the daily free spin. Service-only.
CREATE TABLE public.outfit_spin_planned (
  user_id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.outfit_spin_planned TO service_role;
ALTER TABLE public.outfit_spin_planned ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.flame_wardrobes (
  user_id uuid PRIMARY KEY,
  owned text[] NOT NULL DEFAULT '{}',
  worn text[] NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.flame_wardrobes TO authenticated;
GRANT ALL ON public.flame_wardrobes TO service_role;
ALTER TABLE public.flame_wardrobes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read their own flame wardrobe" ON public.flame_wardrobes FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

-- The first time a rewarded player dresses the flame, the seven-day count starts again once, for one more 110 diamonds.
CREATE TABLE public.flame_cycles (
  user_id uuid PRIMARY KEY,
  start_day date NOT NULL,
  rewarded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.flame_cycles TO authenticated;
GRANT ALL ON public.flame_cycles TO service_role;
ALTER TABLE public.flame_cycles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read their own flame cycle" ON public.flame_cycles FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

ALTER TABLE public.prize_wallet_ledger DROP CONSTRAINT IF EXISTS prize_wallet_ledger_kind_check;
ALTER TABLE public.prize_wallet_ledger ADD CONSTRAINT prize_wallet_ledger_kind_check CHECK (kind IN ('prize','withdrawal','refund','entry_spin','entry_spin_cost','ticket_exchange','outfit_spin','flame_cycle'));
ALTER TABLE public.coin_ledger DROP CONSTRAINT IF EXISTS coin_ledger_kind_check;
ALTER TABLE public.coin_ledger ADD CONSTRAINT coin_ledger_kind_check CHECK (kind IN ('training','stake','win','refund','mission','outfit'));

-- Wallet totals, the winners list and the Admin audit count the new diamond wins exactly like the entry reel's.
DO $$ DECLARE f record; BEGIN
 FOR f IN SELECT pg_get_functiondef(p.oid) AS def FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.prosrc LIKE '%IN(''entry_spin'',''ticket_exchange'')%' LOOP
  EXECUTE replace(f.def, $q$IN('entry_spin','ticket_exchange')$q$, $q$IN('entry_spin','ticket_exchange','outfit_spin','flame_cycle')$q$);
 END LOOP;
END $$;

-- Outcome for a roll in [0, 100): 572, then 110, then a garment; everything else is coins. 999 is not an outcome.
CREATE FUNCTION public.outfit_spin_pick(_roll numeric, _d572 numeric, _d110 numeric, _clothes numeric) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
 SELECT CASE WHEN _roll < _d572 THEN 'd572' WHEN _roll < _d572 + _d110 THEN 'd110' WHEN _roll < _d572 + _d110 + _clothes THEN 'clothes' ELSE 'coins' END $$;

CREATE FUNCTION public.outfit_spin_coins(_roll numeric) RETURNS integer
LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
 SELECT CASE WHEN _roll < 35 THEN 5 WHEN _roll < 65 THEN 10 WHEN _roll < 80 THEN 15 WHEN _roll < 90 THEN 20 WHEN _roll < 97 THEN 30 ELSE 50 END $$;

CREATE FUNCTION public.outfit_spin_status() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); s public.outfit_spin_settings; today date := (now() AT TIME ZONE 'Europe/Chisinau')::date; w public.flame_wardrobes;
BEGIN
 IF me IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 SELECT * INTO s FROM public.outfit_spin_settings WHERE id = 1;
 SELECT * INTO w FROM public.flame_wardrobes WHERE user_id = me;
 RETURN jsonb_build_object(
  'enabled', coalesce(s.enabled, false),
  -- A waiting one-off reopens the wheel even after today's free spin.
  'freeDone', EXISTS (SELECT 1 FROM public.outfit_spins o WHERE o.user_id = me AND o.day = today AND o.kind = 'free')
   AND NOT EXISTS (SELECT 1 FROM public.outfit_spin_planned p WHERE p.user_id = me),
  'paid', (SELECT count(*) FROM public.outfit_spins o WHERE o.user_id = me AND o.day = today AND o.kind = 'paid'),
  'costs', jsonb_build_array(coalesce(s.cost_second, 10), coalesce(s.cost_third, 100)),
  'balance', coalesce((SELECT balance FROM public.prize_wallets WHERE user_id = me), 0),
  'owned', to_jsonb(coalesce(w.owned, '{}'::text[])),
  'worn', to_jsonb(coalesce(w.worn, '{}'::text[])));
END $$;

CREATE FUNCTION public.outfit_spin_take(_paid boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); s public.outfit_spin_settings; today date := (now() AT TIME ZONE 'Europe/Chisinau')::date;
 how text := 'free'; step integer := 1; price integer := 0; paid_n integer; bal integer; result text; item text; won integer := 0; coin_n integer := 0; spin uuid;
 clothes text[] := ARRAY['hat','scarf','gloves','slippers'];
BEGIN
 PERFORM 1 FROM public.profiles WHERE id = me AND NOT banned FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 SELECT * INTO s FROM public.outfit_spin_settings WHERE id = 1;
 IF s.id IS NULL OR NOT s.enabled THEN RAISE EXCEPTION 'Spin closed'; END IF;
 IF coalesce(_paid, false) THEN
  IF NOT EXISTS (SELECT 1 FROM public.outfit_spins o WHERE o.user_id = me AND o.day = today AND o.kind <> 'paid') THEN RAISE EXCEPTION 'Free spin first'; END IF;
  SELECT count(*) INTO paid_n FROM public.outfit_spins o WHERE o.user_id = me AND o.day = today AND o.kind = 'paid';
  -- The second spin of the day costs 10, the third 100; there is no fourth.
  IF paid_n >= 2 THEN RAISE EXCEPTION 'No more spins'; END IF;
  how := 'paid'; step := paid_n + 2;
  price := CASE WHEN paid_n = 0 THEN s.cost_second ELSE s.cost_third END;
  SELECT balance INTO bal FROM public.prize_wallets WHERE user_id = me FOR UPDATE;
  IF bal IS NULL OR bal < price THEN RAISE EXCEPTION 'Insufficient balance'; END IF;
 ELSE
  DELETE FROM public.outfit_spin_planned p WHERE p.user_id = me;
  IF FOUND THEN how := 'gift'; step := 0;
  ELSIF EXISTS (SELECT 1 FROM public.outfit_spins o WHERE o.user_id = me AND o.day = today AND o.kind = 'free') THEN RAISE EXCEPTION 'Already spun';
  END IF;
 END IF;
 result := public.outfit_spin_pick((random() * 100)::numeric, s.pct_d572, s.pct_d110, s.pct_clothes);
 IF result = 'clothes' THEN
  -- A garment the player already owns never drops again; with the wardrobe complete the spin pays coins.
  SELECT c INTO item FROM unnest(clothes) c WHERE NOT EXISTS (SELECT 1 FROM public.flame_wardrobes w WHERE w.user_id = me AND c = ANY (w.owned)) ORDER BY random() LIMIT 1;
  IF item IS NULL THEN coin_n := 50; ELSE result := item; END IF;
 ELSIF result = 'coins' THEN coin_n := public.outfit_spin_coins((random() * 100)::numeric);
 END IF;
 IF coin_n > 0 THEN result := 'c' || coin_n; END IF;
 won := CASE result WHEN 'd110' THEN 110 WHEN 'd572' THEN 572 ELSE 0 END;
 INSERT INTO public.outfit_spins (user_id, day, kind, turn, outcome, diamonds, coins, cost) VALUES (me, today, how, step, result, won, coin_n, price) RETURNING id INTO spin;
 IF price > 0 THEN
  UPDATE public.prize_wallets SET balance = balance - price WHERE user_id = me;
  INSERT INTO public.prize_wallet_ledger (user_id, amount, kind) VALUES (me, -price, 'entry_spin_cost');
 END IF;
 IF won > 0 THEN
  INSERT INTO public.prize_wallets (user_id, balance) VALUES (me, won) ON CONFLICT (user_id) DO UPDATE SET balance = public.prize_wallets.balance + EXCLUDED.balance;
  INSERT INTO public.prize_wallet_ledger (user_id, amount, kind) VALUES (me, won, 'outfit_spin');
 END IF;
 IF coin_n > 0 THEN PERFORM public.coin_move(me, coin_n, 'outfit', NULL); END IF;
 IF item IS NOT NULL THEN
  INSERT INTO public.flame_wardrobes (user_id, owned) VALUES (me, ARRAY[item])
   ON CONFLICT (user_id) DO UPDATE SET owned = array_append(public.flame_wardrobes.owned, item), updated_at = now();
 END IF;
 RETURN jsonb_build_object('outcome', result, 'diamonds', won, 'coins', coin_n, 'item', item, 'cost', price,
  'balance', coalesce((SELECT balance FROM public.prize_wallets WHERE user_id = me), 0),
  'paid', (SELECT count(*) FROM public.outfit_spins o WHERE o.user_id = me AND o.day = today AND o.kind = 'paid'),
  'owned', to_jsonb(coalesce((SELECT w.owned FROM public.flame_wardrobes w WHERE w.user_id = me), '{}'::text[])));
END $$;

-- The player chooses which owned garments the flame wears.
CREATE FUNCTION public.flame_outfit_wear(_items text[]) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); today date := public.activity_today(); have text[]; clean text[]; fresh boolean := false;
BEGIN
 IF me IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 SELECT w.owned INTO have FROM public.flame_wardrobes w WHERE w.user_id = me FOR UPDATE;
 SELECT coalesce(array_agg(DISTINCT x), '{}'::text[]) INTO clean FROM unnest(coalesce(_items, '{}'::text[])) x;
 IF NOT (clean <@ coalesce(have, '{}'::text[])) THEN RAISE EXCEPTION 'Not owned'; END IF;
 UPDATE public.flame_wardrobes SET worn = clean, updated_at = now() WHERE user_id = me;
 -- Dressing the flame restarts the seven days once, and only for a player who already received the first reward.
 IF cardinality(clean) > 0 AND EXISTS (SELECT 1 FROM public.activity_claims c WHERE c.user_id = me) THEN
  INSERT INTO public.flame_cycles (user_id, start_day) VALUES (me, today) ON CONFLICT (user_id) DO NOTHING;
  fresh := FOUND;
 END IF;
 RETURN jsonb_build_object('worn', to_jsonb(clean), 'reset', fresh);
END $$;

REVOKE EXECUTE ON FUNCTION public.outfit_spin_status(), public.outfit_spin_take(boolean), public.flame_outfit_wear(text[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.outfit_spin_status(), public.outfit_spin_take(boolean), public.flame_outfit_wear(text[]) TO authenticated, service_role;

-- After a restart only the days from the restart count.
CREATE OR REPLACE FUNCTION public.activity_streak(_user uuid) RETURNS integer
LANGUAGE plpgsql STABLE SET search_path TO 'public' AS $$
DECLARE d date:=public.activity_today(); n integer:=0; since date:=(SELECT start_day FROM public.flame_cycles WHERE user_id=_user);
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.activity_days WHERE user_id=_user AND day=d AND seconds=300) THEN d:=d-1; END IF;
 WHILE n<7 AND (since IS NULL OR d>=since) AND EXISTS(SELECT 1 FROM public.activity_days WHERE user_id=_user AND day=d AND seconds=300) LOOP n:=n+1; d:=d-1; END LOOP;
 RETURN n;
END $$;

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
 -- Seven days after the restart: one more 110 diamonds straight into the wallet, exactly once.
 IF streak>=7 THEN
  UPDATE public.flame_cycles SET rewarded_at=t WHERE user_id=u AND rewarded_at IS NULL;
  IF FOUND THEN
   INSERT INTO public.prize_wallets(user_id,balance) VALUES(u,110) ON CONFLICT(user_id) DO UPDATE SET balance=prize_wallets.balance+110;
   INSERT INTO public.prize_wallet_ledger(user_id,amount,kind) VALUES(u,110,'flame_cycle');
  END IF;
 END IF;
 RETURN jsonb_build_object('today',d,'streak',streak,'seconds',coalesce((SELECT seconds FROM public.activity_days WHERE user_id=u AND day=d),0));
END $$;

CREATE OR REPLACE FUNCTION public.activity_status() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE u uuid:=auth.uid();
BEGIN
 IF u IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=u AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 RETURN jsonb_build_object('today',public.activity_today(),'streak',public.activity_streak(u),'seconds',coalesce((SELECT seconds FROM public.activity_days WHERE user_id=u AND day=public.activity_today()),0),'days',coalesce((SELECT jsonb_agg(jsonb_build_object('day',day,'seconds',seconds) ORDER BY day) FROM public.activity_days WHERE user_id=u),'[]'::jsonb),'claim',(SELECT to_jsonb(c) FROM public.activity_claims c WHERE user_id=u),
  'cycle',(SELECT jsonb_build_object('start',f.start_day,'rewarded',f.rewarded_at IS NOT NULL) FROM public.flame_cycles f WHERE f.user_id=u));
END $$;

CREATE OR REPLACE FUNCTION public.entry_gifts_waiting() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid();
BEGIN
 IF me IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 RETURN jsonb_build_object(
  'spin', EXISTS (SELECT 1 FROM public.entry_spin_planned WHERE user_id = me),
  'cube', EXISTS (SELECT 1 FROM public.ticket_cube_planned WHERE user_id = me),
  'training', EXISTS (SELECT 1 FROM public.reaction_training_planned WHERE user_id = me),
  'outfit', EXISTS (SELECT 1 FROM public.outfit_spin_planned WHERE user_id = me));
END $$;
