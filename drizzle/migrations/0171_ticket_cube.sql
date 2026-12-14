-- Daily ticket cube: one opening per Chisinau day always gives 1 ticket, sometimes 2-5; tickets are exchanged for wallet diamonds.
CREATE TABLE public.ticket_cube_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled boolean NOT NULL DEFAULT true,
  pct_two numeric(5,2) NOT NULL DEFAULT 15,
  pct_three numeric(5,2) NOT NULL DEFAULT 6,
  pct_four numeric(5,2) NOT NULL DEFAULT 3,
  pct_five numeric(5,2) NOT NULL DEFAULT 1,
  exchange_tickets integer NOT NULL DEFAULT 10 CHECK (exchange_tickets > 0),
  exchange_diamonds integer NOT NULL DEFAULT 5 CHECK (exchange_diamonds > 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ticket_cube_pct_range CHECK (pct_two >= 0 AND pct_three >= 0 AND pct_four >= 0 AND pct_five >= 0 AND pct_two + pct_three + pct_four + pct_five <= 100)
);
GRANT ALL ON public.ticket_cube_settings TO service_role;
ALTER TABLE public.ticket_cube_settings ENABLE ROW LEVEL SECURITY;
INSERT INTO public.ticket_cube_settings (id) VALUES (1);

CREATE TABLE public.ticket_cube_spins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  day date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('daily','gift')),
  tickets smallint NOT NULL CHECK (tickets BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ticket_cube_spins_daily ON public.ticket_cube_spins (user_id, day) WHERE kind = 'daily';
CREATE INDEX ticket_cube_spins_day_idx ON public.ticket_cube_spins (day);
GRANT SELECT ON public.ticket_cube_spins TO authenticated;
GRANT ALL ON public.ticket_cube_spins TO service_role;
ALTER TABLE public.ticket_cube_spins ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read their own cube openings" ON public.ticket_cube_spins FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE TABLE public.ticket_wallets (
  user_id uuid PRIMARY KEY,
  balance integer NOT NULL DEFAULT 0 CHECK (balance >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.ticket_wallets TO authenticated;
GRANT ALL ON public.ticket_wallets TO service_role;
ALTER TABLE public.ticket_wallets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read their own tickets" ON public.ticket_wallets FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE TABLE public.ticket_exchanges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  tickets integer NOT NULL CHECK (tickets > 0),
  diamonds integer NOT NULL CHECK (diamonds > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ticket_exchanges_user_idx ON public.ticket_exchanges (user_id, created_at DESC);
GRANT SELECT ON public.ticket_exchanges TO authenticated;
GRANT ALL ON public.ticket_exchanges TO service_role;
ALTER TABLE public.ticket_exchanges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read their own ticket exchanges" ON public.ticket_exchanges FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

-- Owner-planned openings: used once each, in turn order, instead of the roll. Service-only.
CREATE TABLE public.ticket_cube_planned (
  user_id uuid NOT NULL,
  turn smallint NOT NULL DEFAULT 1,
  tickets smallint NOT NULL CHECK (tickets BETWEEN 1 AND 5),
  PRIMARY KEY (user_id, turn)
);
GRANT ALL ON public.ticket_cube_planned TO service_role;
ALTER TABLE public.ticket_cube_planned ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.prize_wallet_ledger ADD COLUMN ticket_exchange_id uuid REFERENCES public.ticket_exchanges(id);
CREATE UNIQUE INDEX prize_wallet_ledger_ticket_exchange ON public.prize_wallet_ledger (ticket_exchange_id) WHERE ticket_exchange_id IS NOT NULL;
ALTER TABLE public.prize_wallet_ledger DROP CONSTRAINT IF EXISTS prize_wallet_ledger_kind_check;
ALTER TABLE public.prize_wallet_ledger ADD CONSTRAINT prize_wallet_ledger_kind_check CHECK (kind IN ('prize','withdrawal','refund','entry_spin','entry_spin_cost','ticket_exchange'));

-- Tickets for a roll in [0,100): 5, then 4, 3, 2; everything else is the guaranteed single ticket.
CREATE FUNCTION public.ticket_cube_pick(_roll numeric, _two numeric, _three numeric, _four numeric, _five numeric) RETURNS integer
LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
 SELECT CASE WHEN _roll < _five THEN 5 WHEN _roll < _five + _four THEN 4 WHEN _roll < _five + _four + _three THEN 3 WHEN _roll < _five + _four + _three + _two THEN 2 ELSE 1 END
$$;

CREATE FUNCTION public.ticket_cube_status() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); s public.ticket_cube_settings; today date := (now() AT TIME ZONE 'Europe/Chisinau')::date;
BEGIN
 IF me IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 SELECT * INTO s FROM public.ticket_cube_settings WHERE id = 1;
 RETURN jsonb_build_object(
  'enabled', coalesce(s.enabled, false),
  -- A waiting planned opening reopens the cube even after today's opening.
  'done', EXISTS (SELECT 1 FROM public.ticket_cube_spins WHERE user_id = me AND day = today AND kind = 'daily')
   AND NOT EXISTS (SELECT 1 FROM public.ticket_cube_planned WHERE user_id = me),
  'tickets', coalesce((SELECT balance FROM public.ticket_wallets WHERE user_id = me), 0),
  'rateTickets', coalesce(s.exchange_tickets, 10),
  'rateDiamonds', coalesce(s.exchange_diamonds, 5),
  'wallet', coalesce((SELECT balance FROM public.prize_wallets WHERE user_id = me), 0));
END $$;

CREATE FUNCTION public.ticket_cube_take() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); s public.ticket_cube_settings; today date := (now() AT TIME ZONE 'Europe/Chisinau')::date;
 n integer; gift boolean := false; bal integer;
BEGIN
 PERFORM 1 FROM public.profiles WHERE id = me AND NOT banned FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 SELECT * INTO s FROM public.ticket_cube_settings WHERE id = 1;
 IF s.id IS NULL OR NOT s.enabled THEN RAISE EXCEPTION 'Cube closed'; END IF;
 DELETE FROM public.ticket_cube_planned p WHERE p.user_id = me AND p.turn = (SELECT min(q.turn) FROM public.ticket_cube_planned q WHERE q.user_id = me)
  RETURNING p.tickets INTO n;
 IF EXISTS (SELECT 1 FROM public.ticket_cube_spins WHERE user_id = me AND day = today AND kind = 'daily') THEN
  IF n IS NULL THEN RAISE EXCEPTION 'Already opened'; END IF;
  gift := true;
 END IF;
 IF n IS NULL THEN n := public.ticket_cube_pick((random() * 100)::numeric, s.pct_two, s.pct_three, s.pct_four, s.pct_five); END IF;
 INSERT INTO public.ticket_cube_spins (user_id, day, kind, tickets) VALUES (me, today, CASE WHEN gift THEN 'gift' ELSE 'daily' END, n);
 INSERT INTO public.ticket_wallets (user_id, balance) VALUES (me, n)
  ON CONFLICT (user_id) DO UPDATE SET balance = public.ticket_wallets.balance + EXCLUDED.balance, updated_at = now()
  RETURNING balance INTO bal;
 RETURN jsonb_build_object('won', n, 'tickets', bal, 'done', NOT EXISTS (SELECT 1 FROM public.ticket_cube_planned WHERE user_id = me));
END $$;

-- Whole lots only: the owner's rate (10 tickets = 5 diamonds) is read here, never from the browser.
CREATE FUNCTION public.ticket_exchange(_lots integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); s public.ticket_cube_settings; bal integer; cost integer; gain integer; ex uuid; wallet integer;
BEGIN
 PERFORM 1 FROM public.profiles WHERE id = me AND NOT banned FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 IF _lots IS NULL OR _lots < 1 OR _lots > 1000 THEN RAISE EXCEPTION 'Invalid amount'; END IF;
 SELECT * INTO s FROM public.ticket_cube_settings WHERE id = 1;
 IF s.id IS NULL THEN RAISE EXCEPTION 'Exchange closed'; END IF;
 cost := _lots * s.exchange_tickets; gain := _lots * s.exchange_diamonds;
 SELECT balance INTO bal FROM public.ticket_wallets WHERE user_id = me FOR UPDATE;
 IF bal IS NULL OR bal < cost THEN RAISE EXCEPTION 'Not enough tickets'; END IF;
 UPDATE public.ticket_wallets SET balance = balance - cost, updated_at = now() WHERE user_id = me RETURNING balance INTO bal;
 INSERT INTO public.ticket_exchanges (user_id, tickets, diamonds) VALUES (me, cost, gain) RETURNING id INTO ex;
 INSERT INTO public.prize_wallets (user_id, balance) VALUES (me, gain)
  ON CONFLICT (user_id) DO UPDATE SET balance = public.prize_wallets.balance + EXCLUDED.balance RETURNING balance INTO wallet;
 INSERT INTO public.prize_wallet_ledger (user_id, amount, kind, ticket_exchange_id) VALUES (me, gain, 'ticket_exchange', ex);
 RETURN jsonb_build_object('spent', cost, 'diamonds', gain, 'tickets', bal, 'wallet', wallet);
END $$;

REVOKE EXECUTE ON FUNCTION public.ticket_cube_status(), public.ticket_cube_take(), public.ticket_exchange(integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.ticket_cube_status(), public.ticket_cube_take(), public.ticket_exchange(integer) TO authenticated, service_role;
