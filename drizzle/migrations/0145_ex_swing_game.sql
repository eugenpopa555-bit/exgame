ALTER TABLE public.game_schedules DROP CONSTRAINT IF EXISTS game_schedules_game_check;
ALTER TABLE public.game_schedules ADD CONSTRAINT game_schedules_game_check CHECK (game = ANY (ARRAY['lucky-wheel'::text, 'diamond-racing'::text, 'piano-tiles'::text, 'last-zone'::text, 'russian-draughts'::text, 'combat-3d'::text, 'retakes-io'::text, 'ex-runner'::text, 'ex-jump'::text, 'ex-dash'::text, 'ex-swing'::text]));
ALTER TABLE public.game_plays DROP CONSTRAINT IF EXISTS game_plays_game_id_check;
ALTER TABLE public.game_plays ADD CONSTRAINT game_plays_game_id_check CHECK (game_id = ANY (ARRAY['lucky-wheel'::text, 'diamond-racing'::text, 'piano-tiles'::text, 'last-zone'::text, 'russian-draughts'::text, 'ex-runner'::text, 'ex-jump'::text, 'ex-dash'::text, 'ex-swing'::text]));
ALTER TABLE public.game_prizes DROP CONSTRAINT IF EXISTS game_prizes_game_check;
ALTER TABLE public.game_prizes ADD CONSTRAINT game_prizes_game_check CHECK (game = ANY (ARRAY['lucky-wheel'::text, 'diamond-racing'::text, 'piano-tiles'::text, 'russian-draughts'::text, 'ex-runner'::text, 'ex-jump'::text, 'ex-dash'::text, 'ex-swing'::text]));

INSERT INTO public.game_schedules (game, enabled, visible, mode, reward_mode, always_open, open_from, open_until, days)
VALUES ('ex-swing', true, true, 'daily', 'real', true, '00:00', '23:59', ARRAY[1,2,3,4,5,6,7])
ON CONFLICT (game) DO NOTHING;

-- swing:begin
CREATE TABLE public.swing_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  seed integer NOT NULL,
  real_prizes boolean NOT NULL DEFAULT false,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  score integer,
  ticks integer,
  verified boolean
);
CREATE INDEX swing_sessions_user_started ON public.swing_sessions(user_id, started_at DESC);
GRANT SELECT ON public.swing_sessions TO authenticated;
GRANT ALL ON public.swing_sessions TO service_role;
ALTER TABLE public.swing_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read own swing sessions" ON public.swing_sessions FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE FUNCTION public.swing_status() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT jsonb_build_object(
    'serverNow', now(),
    'closed', NOT public.game_is_open('ex-swing'),
    'realPrizes', public.game_has_real_prizes('ex-swing'),
    'nextAt', CASE WHEN public.game_is_unlimited('ex-swing') THEN NULL ELSE
      (SELECT CASE WHEN max(started_at) + interval '24 hours' > now() THEN max(started_at) + interval '24 hours' END
       FROM public.swing_sessions WHERE user_id = (SELECT auth.uid())) END,
    'best', coalesce((SELECT max(score) FROM public.swing_sessions WHERE user_id = (SELECT auth.uid()) AND verified), 0));
$$;
REVOKE ALL ON FUNCTION public.swing_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.swing_status() TO authenticated, service_role;

CREATE FUNCTION public.start_swing() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); last timestamptz; unl boolean; is_real boolean; sid uuid; sd integer;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  PERFORM 1 FROM public.game_schedules WHERE game = 'ex-swing' FOR SHARE;
  IF NOT public.game_is_open('ex-swing') OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND NOT banned) THEN
    RETURN jsonb_build_object('allowed', false, 'closed', true);
  END IF;
  -- One start at a time per player, so two taps cannot open two attempts.
  PERFORM pg_advisory_xact_lock(hashtext('swing:' || me::text));
  unl := public.game_is_unlimited('ex-swing');
  SELECT max(started_at) INTO last FROM public.swing_sessions WHERE user_id = me;
  IF NOT unl AND last IS NOT NULL AND last + interval '24 hours' > now() THEN
    RETURN jsonb_build_object('allowed', false, 'closed', false, 'nextAt', last + interval '24 hours');
  END IF;
  is_real := public.game_has_real_prizes('ex-swing') AND EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND ff_uid IS NOT NULL);
  sd := floor(random() * 2147483647)::integer;
  INSERT INTO public.swing_sessions(user_id, seed, real_prizes) VALUES (me, sd, is_real) RETURNING id INTO sid;
  RETURN jsonb_build_object('allowed', true, 'id', sid, 'seed', sd, 'realPrizes', is_real,
    'nextAt', CASE WHEN unl THEN NULL ELSE now() + interval '24 hours' END);
END $$;
REVOKE ALL ON FUNCTION public.start_swing() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_swing() TO authenticated, service_role;

-- Service-only: the server replays the run and passes the score it computed itself.
CREATE FUNCTION public.settle_swing(_caller uuid, _session uuid, _score integer, _ticks integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE s public.swing_sessions; p public.profiles; ok boolean; won boolean := false; live boolean;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('swing:' || _caller::text));
  SELECT * INTO s FROM public.swing_sessions WHERE id = _session AND user_id = _caller FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Session unavailable'; END IF;
  live := s.real_prizes AND public.game_has_real_prizes('ex-swing');
  IF s.finished_at IS NOT NULL THEN
    RETURN jsonb_build_object('score', coalesce(s.score, 0), 'verified', coalesce(s.verified, false), 'test', NOT s.real_prizes,
      'prize', EXISTS (SELECT 1 FROM public.game_prizes WHERE source_key = 'swing:' || s.id::text));
  END IF;
  -- A run cannot hold more 60-per-second steps than the time that really passed since its start.
  ok := _score >= 0 AND _ticks >= 0
    AND _ticks::numeric * 1000 / 60 * 0.97 <= extract(epoch FROM now() - s.started_at) * 1000 + 2000
    AND now() - s.started_at < interval '2 hours';
  UPDATE public.swing_sessions SET finished_at = now(), ticks = _ticks, verified = ok, score = CASE WHEN ok THEN _score ELSE 0 END WHERE id = s.id;
  IF ok AND _score >= 15000 AND live THEN
    SELECT * INTO p FROM public.profiles WHERE id = _caller AND NOT banned AND ff_uid IS NOT NULL;
    IF p.id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.game_prizes WHERE user_id = _caller AND game = 'ex-swing' AND created_at > now() - interval '24 hours') THEN
      INSERT INTO public.game_prizes(user_id, game, source_key, diamonds, ff_uid, nickname)
      VALUES (_caller, 'ex-swing', 'swing:' || s.id::text, 210, p.ff_uid, p.ff_nickname);
      won := true;
    END IF;
  END IF;
  RETURN jsonb_build_object('score', CASE WHEN ok THEN _score ELSE 0 END, 'verified', ok, 'test', NOT live, 'prize', won);
END $$;
REVOKE ALL ON FUNCTION public.settle_swing(uuid, uuid, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_swing(uuid, uuid, integer, integer) TO service_role;
-- swing:end

-- The wallet, its admin check and the play counter each repeat the list of games that pay diamonds: extend every copy.
DO $$
DECLARE r record; old_list text := $q$IN('lucky-wheel','diamond-racing','ex-runner','ex-jump','ex-dash')$q$; new_list text := $q$IN('lucky-wheel','diamond-racing','ex-runner','ex-jump','ex-dash','ex-swing')$q$; n integer := 0;
BEGIN
  FOR r IN SELECT p.proname, pg_get_functiondef(p.oid) AS def FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace
    WHERE s.nspname = 'public' AND p.proname IN ('wallet_summary','admin_wallet_audit','wallet_bank_reward','wallet_players','wallet_bank_all','wallet_credit_pending') LOOP
    IF position(old_list IN r.def) = 0 THEN RAISE EXCEPTION 'Game list not found in %', r.proname; END IF;
    EXECUTE replace(r.def, old_list, new_list);
    n := n + 1;
  END LOOP;
  IF n <> 6 THEN RAISE EXCEPTION 'Expected 6 wallet functions, found %', n; END IF;
  SELECT pg_get_functiondef(p.oid) INTO r.def FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace WHERE s.nspname = 'public' AND p.proname = 'record_game_play';
  IF position($q$('lucky-wheel','diamond-racing','piano-tiles','ex-runner','ex-jump','ex-dash')$q$ IN r.def) = 0 THEN RAISE EXCEPTION 'Game list not found in record_game_play'; END IF;
  EXECUTE replace(r.def, $q$('lucky-wheel','diamond-racing','piano-tiles','ex-runner','ex-jump','ex-dash')$q$, $q$('lucky-wheel','diamond-racing','piano-tiles','ex-runner','ex-jump','ex-dash','ex-swing')$q$);
END $$;

DROP TRIGGER IF EXISTS game_prize_auto_bank ON public.game_prizes;
CREATE CONSTRAINT TRIGGER game_prize_auto_bank AFTER INSERT ON public.game_prizes DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  WHEN (new.status = 'pending' AND NOT new.wallet_banked AND new.prize_label IS NULL AND new.game = ANY (ARRAY['lucky-wheel'::text, 'diamond-racing'::text, 'ex-runner'::text, 'ex-jump'::text, 'ex-dash'::text, 'ex-swing'::text]))
  EXECUTE FUNCTION public.wallet_auto_bank_trigger();