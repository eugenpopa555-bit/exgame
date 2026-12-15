-- Diamonds in the flame wardrobe wheel are off until the owner activates each prize and supplies its remaining count.
ALTER TABLE public.outfit_spin_settings
  ADD COLUMN d110_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN d572_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN d110_stock integer NOT NULL DEFAULT 0 CHECK (d110_stock >= 0),
  ADD COLUMN d572_stock integer NOT NULL DEFAULT 0 CHECK (d572_stock >= 0);

-- Existing percentage settings remain ready for Admin, but cannot pay while switched off or out of stock.
UPDATE public.outfit_spin_settings SET d110_enabled = false, d572_enabled = false, d110_stock = 0, d572_stock = 0 WHERE id = 1;

CREATE OR REPLACE FUNCTION public.outfit_spin_take(_paid boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); s public.outfit_spin_settings; today date := (now() AT TIME ZONE 'Europe/Chisinau')::date;
 how text := 'free'; step integer := 1; price integer := 0; paid_n integer; bal integer; result text; item text; won integer := 0; coin_n integer := 0; spin uuid;
 d110_pct numeric; d572_pct numeric;
 clothes text[] := ARRAY['hat','scarf','gloves','slippers'];
BEGIN
 PERFORM 1 FROM public.profiles WHERE id = me AND NOT banned FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 -- Lock the single settings row so two simultaneous wins cannot spend the same last diamond prize.
 SELECT * INTO s FROM public.outfit_spin_settings WHERE id = 1 FOR UPDATE;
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
 d110_pct := CASE WHEN s.d110_enabled AND s.d110_stock > 0 THEN s.pct_d110 ELSE 0 END;
 d572_pct := CASE WHEN s.d572_enabled AND s.d572_stock > 0 THEN s.pct_d572 ELSE 0 END;
 result := public.outfit_spin_pick((random() * 100)::numeric, d572_pct, d110_pct, s.pct_clothes);
 IF result = 'clothes' THEN
  -- A garment the player already owns never drops again; with the wardrobe complete the spin pays coins.
  SELECT c INTO item FROM unnest(clothes) c WHERE NOT EXISTS (SELECT 1 FROM public.flame_wardrobes w WHERE w.user_id = me AND c = ANY (w.owned)) ORDER BY random() LIMIT 1;
  IF item IS NULL THEN coin_n := 50; ELSE result := item; END IF;
 ELSIF result = 'coins' THEN coin_n := public.outfit_spin_coins((random() * 100)::numeric);
 END IF;
 IF coin_n > 0 THEN result := 'c' || coin_n; END IF;
 won := CASE result WHEN 'd110' THEN 110 WHEN 'd572' THEN 572 ELSE 0 END;
 IF won > 0 THEN
  UPDATE public.outfit_spin_settings SET
   d110_stock = d110_stock - (result = 'd110')::integer,
   d572_stock = d572_stock - (result = 'd572')::integer,
   updated_at = now()
  WHERE id = 1;
 END IF;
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

REVOKE EXECUTE ON FUNCTION public.outfit_spin_take(boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.outfit_spin_take(boolean) TO authenticated, service_role;
