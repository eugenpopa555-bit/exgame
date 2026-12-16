-- Key chest and card album: one free chest a day (two more for F coins) drops a collectible card; duplicates and finished sets pay F coins only.
CREATE TABLE public.card_catalog (
  card text PRIMARY KEY,
  rarity text NOT NULL CHECK (rarity IN ('common','rare','epic','legend')),
  pos smallint NOT NULL UNIQUE
);
GRANT SELECT ON public.card_catalog TO authenticated;
GRANT ALL ON public.card_catalog TO service_role;
ALTER TABLE public.card_catalog ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in players read the card list" ON public.card_catalog FOR SELECT TO authenticated USING (true);
INSERT INTO public.card_catalog (card, rarity, pos) VALUES
 ('flame','common',1),('penguin','common',2),('runner','common',3),('puzzle','common',4),('coin','common',5),
 ('dragon','rare',6),('racer','rare',7),('king','rare',8),('golem','rare',9),
 ('hunter','epic',10),('queen','epic',11),('gold','legend',12);

CREATE TABLE public.card_chest_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled boolean NOT NULL DEFAULT true,
  pct_rare numeric(5,2) NOT NULL DEFAULT 22,
  pct_epic numeric(5,2) NOT NULL DEFAULT 7,
  pct_legend numeric(5,2) NOT NULL DEFAULT 1,
  price_two integer NOT NULL DEFAULT 40 CHECK (price_two > 0),
  price_three integer NOT NULL DEFAULT 100 CHECK (price_three > 0),
  -- The whole album pays real diamonds only while the owner's switch is on and prizes remain.
  album_enabled boolean NOT NULL DEFAULT false,
  album_diamonds integer NOT NULL DEFAULT 110 CHECK (album_diamonds BETWEEN 1 AND 5000),
  album_stock integer NOT NULL DEFAULT 0 CHECK (album_stock >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT card_chest_pct_range CHECK (pct_rare >= 0 AND pct_epic >= 0 AND pct_legend >= 0 AND pct_rare + pct_epic + pct_legend <= 100)
);
GRANT ALL ON public.card_chest_settings TO service_role;
ALTER TABLE public.card_chest_settings ENABLE ROW LEVEL SECURITY;
INSERT INTO public.card_chest_settings (id) VALUES (1);

CREATE TABLE public.card_chest_opens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  day date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('free','paid','gift')),
  card text NOT NULL REFERENCES public.card_catalog(card),
  duplicate boolean NOT NULL DEFAULT false,
  coins integer NOT NULL DEFAULT 0 CHECK (coins >= 0),
  cost integer NOT NULL DEFAULT 0 CHECK (cost >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX card_chest_opens_free ON public.card_chest_opens (user_id, day) WHERE kind = 'free';
CREATE INDEX card_chest_opens_user_day ON public.card_chest_opens (user_id, day);
CREATE INDEX card_chest_opens_day ON public.card_chest_opens (day);
CREATE INDEX card_chest_opens_card ON public.card_chest_opens (card);
GRANT SELECT ON public.card_chest_opens TO authenticated;
GRANT ALL ON public.card_chest_opens TO service_role;
ALTER TABLE public.card_chest_opens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read their own chest openings" ON public.card_chest_opens FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE TABLE public.player_cards (
  user_id uuid NOT NULL,
  card text NOT NULL REFERENCES public.card_catalog(card),
  copies integer NOT NULL DEFAULT 1 CHECK (copies > 0),
  first_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, card)
);
CREATE INDEX player_cards_card ON public.player_cards (card);
GRANT SELECT ON public.player_cards TO authenticated;
GRANT ALL ON public.player_cards TO service_role;
ALTER TABLE public.player_cards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read their own cards" ON public.player_cards FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE TABLE public.card_set_rewards (
  user_id uuid NOT NULL,
  set_name text NOT NULL CHECK (set_name IN ('common','rare','epic','legend','all')),
  coins integer NOT NULL DEFAULT 0 CHECK (coins >= 0),
  diamonds integer NOT NULL DEFAULT 0 CHECK (diamonds >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, set_name)
);
GRANT SELECT ON public.card_set_rewards TO authenticated;
GRANT ALL ON public.card_set_rewards TO service_role;
ALTER TABLE public.card_set_rewards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read their own set rewards" ON public.card_set_rewards FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

ALTER TABLE public.coin_ledger DROP CONSTRAINT IF EXISTS coin_ledger_kind_check;
ALTER TABLE public.coin_ledger ADD CONSTRAINT coin_ledger_kind_check CHECK (kind IN ('training','stake','win','refund','mission','outfit','ads','cards'));
ALTER TABLE public.prize_wallet_ledger DROP CONSTRAINT IF EXISTS prize_wallet_ledger_kind_check;
ALTER TABLE public.prize_wallet_ledger ADD CONSTRAINT prize_wallet_ledger_kind_check CHECK (kind IN ('prize','withdrawal','refund','entry_spin','entry_spin_cost','ticket_exchange','outfit_spin','flame_cycle','card_album'));
-- Wallet totals, the players list and the Admin audit count the album diamonds like the other entry wins.
DO $$ DECLARE f record; BEGIN
 FOR f IN SELECT pg_get_functiondef(p.oid) AS def FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.prosrc LIKE '%''outfit_spin'',''flame_cycle'')%' LOOP
  EXECUTE replace(f.def, $q$'outfit_spin','flame_cycle')$q$, $q$'outfit_spin','flame_cycle','card_album')$q$);
 END LOOP;
END $$;

-- Rarity for a roll in [0,100): legendary, then epic, then rare; everything else is common.
CREATE FUNCTION public.card_chest_pick(_roll numeric, _rare numeric, _epic numeric, _legend numeric) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
 SELECT CASE WHEN _roll < _legend THEN 'legend' WHEN _roll < _legend + _epic THEN 'epic' WHEN _roll < _legend + _epic + _rare THEN 'rare' ELSE 'common' END
$$;
-- F coins given back for a card the player already owns.
CREATE FUNCTION public.card_duplicate_coins(_rarity text) RETURNS integer
LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
 SELECT CASE _rarity WHEN 'legend' THEN 80 WHEN 'epic' THEN 30 WHEN 'rare' THEN 12 ELSE 5 END
$$;
-- F coins for a finished rarity set; the whole album ('all') pays diamonds instead.
CREATE FUNCTION public.card_set_coins(_set text) RETURNS integer
LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
 SELECT CASE _set WHEN 'all' THEN 0 WHEN 'legend' THEN 400 WHEN 'epic' THEN 250 WHEN 'rare' THEN 120 WHEN 'common' THEN 60 END
$$;

CREATE FUNCTION public.card_chest_status() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); s public.card_chest_settings; today date := (now() AT TIME ZONE 'Europe/Chisinau')::date;
BEGIN
 IF me IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 SELECT * INTO s FROM public.card_chest_settings WHERE id = 1;
 RETURN jsonb_build_object(
  'enabled', coalesce(s.enabled, false),
  'freeDone', EXISTS (SELECT 1 FROM public.card_chest_opens WHERE user_id = me AND day = today AND kind = 'free'),
  'paid', (SELECT count(*) FROM public.card_chest_opens WHERE user_id = me AND day = today AND kind = 'paid'),
  'prices', jsonb_build_array(coalesce(s.price_two, 40), coalesce(s.price_three, 100)),
  'coins', coalesce((SELECT balance FROM public.coin_wallets WHERE user_id = me), 0),
  'album', jsonb_build_object('active', coalesce(s.album_enabled AND s.album_stock > 0, false), 'diamonds', coalesce(s.album_diamonds, 0)),
  'cards', coalesce((SELECT jsonb_object_agg(card, copies) FROM public.player_cards WHERE user_id = me), '{}'::jsonb),
  'claimed', coalesce((SELECT jsonb_agg(set_name) FROM public.card_set_rewards WHERE user_id = me), '[]'::jsonb));
END $$;

-- One free chest per Chisinau day, then at most two more for F coins; the card is chosen here, never by the browser.
CREATE FUNCTION public.card_chest_open(_paid boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); s public.card_chest_settings; today date := (now() AT TIME ZONE 'Europe/Chisinau')::date;
 free_done boolean; paid_n integer; price integer := 0; rar text; won text; n integer; back integer := 0; bal integer;
BEGIN
 PERFORM 1 FROM public.profiles WHERE id = me AND NOT banned FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 SELECT * INTO s FROM public.card_chest_settings WHERE id = 1;
 IF s.id IS NULL OR NOT s.enabled THEN RAISE EXCEPTION 'Chest closed'; END IF;
 free_done := EXISTS (SELECT 1 FROM public.card_chest_opens WHERE user_id = me AND day = today AND kind = 'free');
 SELECT count(*) INTO paid_n FROM public.card_chest_opens WHERE user_id = me AND day = today AND kind = 'paid';
 IF coalesce(_paid, false) THEN
  IF NOT free_done THEN RAISE EXCEPTION 'Free chest first'; END IF;
  IF paid_n >= 2 THEN RAISE EXCEPTION 'No more chests today'; END IF;
  price := CASE WHEN paid_n = 0 THEN s.price_two ELSE s.price_three END;
  PERFORM public.coin_move(me, -price, 'cards', NULL);
  paid_n := paid_n + 1;
 ELSIF free_done THEN RAISE EXCEPTION 'Already opened';
 END IF;
 rar := public.card_chest_pick((random() * 100)::numeric, s.pct_rare, s.pct_epic, s.pct_legend);
 SELECT card INTO won FROM public.card_catalog WHERE rarity = rar ORDER BY random() LIMIT 1;
 INSERT INTO public.player_cards (user_id, card) VALUES (me, won)
  ON CONFLICT (user_id, card) DO UPDATE SET copies = public.player_cards.copies + 1 RETURNING copies INTO n;
 IF n > 1 THEN back := public.card_duplicate_coins(rar); PERFORM public.coin_move(me, back, 'cards', NULL); END IF;
 INSERT INTO public.card_chest_opens (user_id, day, kind, card, duplicate, coins, cost)
  VALUES (me, today, CASE WHEN coalesce(_paid, false) THEN 'paid' ELSE 'free' END, won, n > 1, back, price);
 SELECT balance INTO bal FROM public.coin_wallets WHERE user_id = me;
 RETURN jsonb_build_object('card', won, 'rarity', rar, 'duplicate', n > 1, 'copies', n, 'coins', back, 'cost', price,
  'balance', coalesce(bal, 0), 'paid', paid_n);
END $$;

-- A finished rarity set pays its F coins once; the whole album pays the owner's diamonds once, only while he has it switched on with prizes left.
CREATE FUNCTION public.card_set_claim(_set text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); gain integer := public.card_set_coins(_set); need integer; have integer; bal integer; s public.card_chest_settings; gems integer := 0; wallet integer;
BEGIN
 PERFORM 1 FROM public.profiles WHERE id = me AND NOT banned FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 IF gain IS NULL THEN RAISE EXCEPTION 'Unknown set'; END IF;
 SELECT count(*) INTO need FROM public.card_catalog c WHERE _set = 'all' OR c.rarity = _set;
 SELECT count(*) INTO have FROM public.player_cards p JOIN public.card_catalog c ON c.card = p.card WHERE p.user_id = me AND (_set = 'all' OR c.rarity = _set);
 IF need = 0 OR have < need THEN RAISE EXCEPTION 'Set not complete'; END IF;
 IF EXISTS (SELECT 1 FROM public.card_set_rewards WHERE user_id = me AND set_name = _set) THEN RAISE EXCEPTION 'Already claimed'; END IF;
 IF _set = 'all' THEN
  SELECT * INTO s FROM public.card_chest_settings WHERE id = 1 FOR UPDATE;
  IF s.id IS NULL OR NOT s.album_enabled OR s.album_stock < 1 THEN RAISE EXCEPTION 'Prize not active'; END IF;
  gems := s.album_diamonds;
  UPDATE public.card_chest_settings SET album_stock = album_stock - 1, updated_at = now() WHERE id = 1;
  INSERT INTO public.card_set_rewards (user_id, set_name, diamonds) VALUES (me, _set, gems);
  INSERT INTO public.prize_wallets (user_id, balance) VALUES (me, gems)
   ON CONFLICT (user_id) DO UPDATE SET balance = public.prize_wallets.balance + EXCLUDED.balance RETURNING balance INTO wallet;
  INSERT INTO public.prize_wallet_ledger (user_id, amount, kind) VALUES (me, gems, 'card_album');
  SELECT balance INTO bal FROM public.coin_wallets WHERE user_id = me;
 ELSE
  INSERT INTO public.card_set_rewards (user_id, set_name, coins) VALUES (me, _set, gain);
  bal := public.coin_move(me, gain, 'cards', NULL);
 END IF;
 RETURN jsonb_build_object('set', _set, 'coins', CASE WHEN _set = 'all' THEN 0 ELSE gain END, 'diamonds', gems, 'balance', coalesce(bal, 0), 'wallet', wallet);
END $$;

REVOKE EXECUTE ON FUNCTION public.card_chest_pick(numeric, numeric, numeric, numeric), public.card_duplicate_coins(text), public.card_set_coins(text) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.card_chest_status(), public.card_chest_open(boolean), public.card_set_claim(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.card_chest_status(), public.card_chest_open(boolean), public.card_set_claim(text) TO authenticated, service_role;

-- Sending the entry screens again also restarts today's key chest (free chest and both coin prices); cards and coins won stay.
ALTER TABLE public.entry_replays ADD COLUMN chests integer NOT NULL DEFAULT 0;
CREATE OR REPLACE FUNCTION public.admin_entry_replay(_admin uuid) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE today date := (now() AT TIME ZONE 'Europe/Chisinau')::date; spun integer; opened integer; trained integer; dressed integer; chested integer;
 s public.entry_spin_settings; c public.ticket_cube_settings;
BEGIN
 IF _admin IS NULL OR NOT public.has_role(_admin, 'superadmin') OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _admin AND NOT banned) THEN RAISE EXCEPTION 'Forbidden'; END IF;
 -- One replay at a time, so counts and gifts are not doubled by a double press.
 PERFORM pg_advisory_xact_lock(hashtext('entry_replay'));
 WITH moved AS (UPDATE public.entry_spins SET kind = 'gift' WHERE day = today AND kind IN ('free', 'paid') RETURNING user_id)
  SELECT count(DISTINCT user_id) INTO spun FROM moved;
 WITH moved AS (UPDATE public.ticket_cube_spins SET kind = 'gift' WHERE day = today AND kind = 'daily' RETURNING user_id)
  SELECT count(*) INTO opened FROM moved;
 WITH gone AS (DELETE FROM public.reaction_trainings WHERE day = today RETURNING user_id)
  SELECT count(*) INTO trained FROM gone;
 -- The flame wardrobe wheel: today's free and paid turns become gifts, so the free turn and both prices start again; garments, coins and diamonds won stay.
 WITH moved AS (UPDATE public.outfit_spins SET kind = 'gift' WHERE day = today AND kind IN ('free', 'paid') RETURNING user_id)
  SELECT count(DISTINCT user_id) INTO dressed FROM moved;
 WITH moved AS (UPDATE public.card_chest_opens SET kind = 'gift' WHERE day = today AND kind IN ('free', 'paid') RETURNING user_id)
  SELECT count(DISTINCT user_id) INTO chested FROM moved;
 -- Administrators skip the daily screens, so the one who asked gets a prepared turn of each, decided by the same chances.
 SELECT * INTO s FROM public.entry_spin_settings WHERE id = 1;
 IF s.id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.entry_spin_planned WHERE user_id = _admin) THEN
  INSERT INTO public.entry_spin_planned (user_id, turn, outcome)
   VALUES (_admin, 1, public.entry_spin_pick((random() * 100)::numeric, s.pct_one, s.pct_five, s.pct_ten, s.pct_box));
 END IF;
 SELECT * INTO c FROM public.ticket_cube_settings WHERE id = 1;
 IF c.id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.ticket_cube_planned WHERE user_id = _admin) THEN
  INSERT INTO public.ticket_cube_planned (user_id, turn, tickets)
   VALUES (_admin, 1, public.ticket_cube_pick((random() * 100)::numeric, c.pct_two, c.pct_three, c.pct_four, c.pct_five));
 END IF;
 INSERT INTO public.reaction_training_planned (user_id) VALUES (_admin) ON CONFLICT (user_id) DO NOTHING;
 INSERT INTO public.outfit_spin_planned (user_id) VALUES (_admin) ON CONFLICT (user_id) DO NOTHING;
 INSERT INTO public.entry_replays (admin_id, day, spins, cubes, trainings, outfits, chests) VALUES (_admin, today, spun, opened, trained, dressed, chested);
 RETURN jsonb_build_object('spins', spun, 'cubes', opened, 'trainings', trained, 'outfits', dressed, 'chests', chested,
  'sentToday', (SELECT count(*) FROM public.entry_replays WHERE day = today));
END $function$;
