-- Advertising in the Android app: the owner's switches and the once-a-day coin reward for the two entry ads.
CREATE TABLE public.ad_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled boolean NOT NULL DEFAULT true,
  interstitial_unit text NOT NULL DEFAULT 'ca-app-pub-9847885218361685/5197731488',
  rewarded_unit text NOT NULL DEFAULT '',
  places text[] NOT NULL DEFAULT ARRAY['combat-3d','dame','diamond-racing','ex-dash','ex-jump','ex-puzzle','ex-runner','ex-swing','last-zone','piano-tiles','race-room','retakes-io','roata-norocului'],
  every_games integer NOT NULL DEFAULT 2 CHECK (every_games BETWEEN 1 AND 20),
  min_gap_seconds integer NOT NULL DEFAULT 180 CHECK (min_gap_seconds BETWEEN 30 AND 3600),
  daily_cap integer NOT NULL DEFAULT 8 CHECK (daily_cap BETWEEN 0 AND 100),
  entry_enabled boolean NOT NULL DEFAULT true,
  entry_coins integer NOT NULL DEFAULT 100 CHECK (entry_coins BETWEEN 0 AND 1000),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.ad_settings(id) VALUES (1);
ALTER TABLE public.ad_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ad_settings FROM anon, authenticated;
GRANT SELECT ON public.ad_settings TO authenticated;
GRANT ALL ON public.ad_settings TO service_role;
CREATE POLICY "Signed-in players read the ad switches" ON public.ad_settings FOR SELECT TO authenticated USING (true);

CREATE TABLE public.ad_entry_rewards (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  day date NOT NULL,
  coins integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, day)
);
ALTER TABLE public.ad_entry_rewards ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ad_entry_rewards FROM anon, authenticated;
GRANT SELECT ON public.ad_entry_rewards TO authenticated;
GRANT ALL ON public.ad_entry_rewards TO service_role;
CREATE POLICY "Players read their own ad rewards" ON public.ad_entry_rewards FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

ALTER TABLE public.coin_ledger DROP CONSTRAINT IF EXISTS coin_ledger_kind_check;
ALTER TABLE public.coin_ledger ADD CONSTRAINT coin_ledger_kind_check CHECK (kind IN ('training','stake','win','refund','mission','outfit','ads'));

-- Pays the entry-ads coins once per player and Chisinau day; the server calls it after the app reports both ads watched.
CREATE FUNCTION public.ad_entry_claim(_user uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE today date := (now() AT TIME ZONE 'Europe/Chisinau')::date; s public.ad_settings%ROWTYPE; b integer;
BEGIN
 IF _user IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = _user AND NOT coalesce(p.banned, false)) THEN RAISE EXCEPTION 'Invalid player'; END IF;
 SELECT * INTO s FROM public.ad_settings WHERE id = 1;
 IF NOT s.enabled OR NOT s.entry_enabled THEN RETURN jsonb_build_object('paid', false, 'coins', 0); END IF;
 INSERT INTO public.ad_entry_rewards(user_id, day, coins) VALUES (_user, today, s.entry_coins) ON CONFLICT (user_id, day) DO NOTHING;
 IF NOT FOUND THEN RETURN jsonb_build_object('paid', false, 'coins', 0); END IF;
 IF s.entry_coins > 0 THEN b := public.coin_move(_user, s.entry_coins, 'ads', NULL); END IF;
 RETURN jsonb_build_object('paid', s.entry_coins > 0, 'coins', s.entry_coins, 'balance', b);
END $$;
REVOKE ALL ON FUNCTION public.ad_entry_claim(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ad_entry_claim(uuid) TO service_role;
