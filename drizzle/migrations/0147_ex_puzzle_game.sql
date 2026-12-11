ALTER TABLE public.game_schedules DROP CONSTRAINT IF EXISTS game_schedules_game_check;
ALTER TABLE public.game_schedules ADD CONSTRAINT game_schedules_game_check CHECK (game = ANY (ARRAY['lucky-wheel'::text, 'diamond-racing'::text, 'piano-tiles'::text, 'last-zone'::text, 'russian-draughts'::text, 'combat-3d'::text, 'retakes-io'::text, 'ex-runner'::text, 'ex-jump'::text, 'ex-dash'::text, 'ex-swing'::text, 'ex-puzzle'::text]));
ALTER TABLE public.game_plays DROP CONSTRAINT IF EXISTS game_plays_game_id_check;
ALTER TABLE public.game_plays ADD CONSTRAINT game_plays_game_id_check CHECK (game_id = ANY (ARRAY['lucky-wheel'::text, 'diamond-racing'::text, 'piano-tiles'::text, 'last-zone'::text, 'russian-draughts'::text, 'ex-runner'::text, 'ex-jump'::text, 'ex-dash'::text, 'ex-swing'::text, 'ex-puzzle'::text]));
ALTER TABLE public.game_prizes DROP CONSTRAINT IF EXISTS game_prizes_game_check;
ALTER TABLE public.game_prizes ADD CONSTRAINT game_prizes_game_check CHECK (game = ANY (ARRAY['lucky-wheel'::text, 'diamond-racing'::text, 'piano-tiles'::text, 'russian-draughts'::text, 'ex-runner'::text, 'ex-jump'::text, 'ex-dash'::text, 'ex-swing'::text, 'ex-puzzle'::text]));

INSERT INTO public.game_schedules (game, enabled, visible, mode, reward_mode, always_open, open_from, open_until, days)
VALUES ('ex-puzzle', true, true, 'daily', 'real', true, '00:00', '23:59', ARRAY[1,2,3,4,5,6,7])
ON CONFLICT (game) DO NOTHING;

-- puzzle:begin
CREATE TABLE public.puzzle_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  seed integer NOT NULL,
  real_prizes boolean NOT NULL DEFAULT false,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  score integer,
  moves integer,
  verified boolean
);
CREATE INDEX puzzle_sessions_user_started ON public.puzzle_sessions(user_id, started_at DESC);
GRANT SELECT ON public.puzzle_sessions TO authenticated;
GRANT ALL ON public.puzzle_sessions TO service_role;
ALTER TABLE public.puzzle_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read own puzzle sessions" ON public.puzzle_sessions FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE FUNCTION public.puzzle_status() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT jsonb_build_object(
    'serverNow', now(),
    'closed', NOT public.game_is_open('ex-puzzle'),
    'realPrizes', public.game_has_real_prizes('ex-puzzle'),
    'nextAt', CASE WHEN public.game_is_unlimited('ex-puzzle') THEN NULL ELSE
      (SELECT CASE WHEN max(started_at) + interval '24 hours' > now() THEN max(started_at) + interval '24 hours' END
       FROM public.puzzle_sessions WHERE user_id = (SELECT auth.uid())) END,
    'best', coalesce((SELECT max(score) FROM public.puzzle_sessions WHERE user_id = (SELECT auth.uid()) AND verified), 0));
$$;
REVOKE ALL ON FUNCTION public.puzzle_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.puzzle_status() TO authenticated, service_role;

CREATE FUNCTION public.start_puzzle() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); last timestamptz; unl boolean; is_real boolean; sid uuid; sd integer;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  PERFORM 1 FROM public.game_schedules WHERE game = 'ex-puzzle' FOR SHARE;
  IF NOT public.game_is_open('ex-puzzle') OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND NOT banned) THEN
    RETURN jsonb_build_object('allowed', false, 'closed', true);
  END IF;
  -- One start at a time per player, so two taps cannot open two attempts.
  PERFORM pg_advisory_xact_lock(hashtext('puzzle:' || me::text));
  unl := public.game_is_unlimited('ex-puzzle');
  SELECT max(started_at) INTO last FROM public.puzzle_sessions WHERE user_id = me;
  IF NOT unl AND last IS NOT NULL AND last + interval '24 hours' > now() THEN
    RETURN jsonb_build_object('allowed', false, 'closed', false, 'nextAt', last + interval '24 hours');
  END IF;
  is_real := public.game_has_real_prizes('ex-puzzle') AND EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND ff_uid IS NOT NULL);
  sd := floor(random() * 2147483647)::integer;
  INSERT INTO public.puzzle_sessions(user_id, seed, real_prizes) VALUES (me, sd, is_real) RETURNING id INTO sid;
  RETURN jsonb_build_object('allowed', true, 'id', sid, 'seed', sd, 'realPrizes', is_real,
    'nextAt', CASE WHEN unl THEN NULL ELSE now() + interval '24 hours' END);
END $$;
REVOKE ALL ON FUNCTION public.start_puzzle() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_puzzle() TO authenticated, service_role;

-- Service-only: the server replays the moves and passes the score it computed itself.
CREATE FUNCTION public.settle_puzzle(_caller uuid, _session uuid, _score integer, _moves integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE s public.puzzle_sessions; p public.profiles; ok boolean; won boolean := false; live boolean;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('puzzle:' || _caller::text));
  SELECT * INTO s FROM public.puzzle_sessions WHERE id = _session AND user_id = _caller FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Session unavailable'; END IF;
  live := s.real_prizes AND public.game_has_real_prizes('ex-puzzle');
  IF s.finished_at IS NOT NULL THEN
    RETURN jsonb_build_object('score', coalesce(s.score, 0), 'verified', coalesce(s.verified, false), 'test', NOT s.real_prizes,
      'prize', EXISTS (SELECT 1 FROM public.game_prizes WHERE source_key = 'puzzle:' || s.id::text));
  END IF;
  -- The whole run has 15 real minutes (plus 45 seconds for the report to arrive), and nobody moves pieces faster than three per second.
  ok := _score >= 0 AND _moves >= 0
    AND now() - s.started_at <= interval '15 minutes 45 seconds'
    AND _moves::numeric * 0.3 <= extract(epoch FROM now() - s.started_at) + 2;
  UPDATE public.puzzle_sessions SET finished_at = now(), moves = _moves, verified = ok, score = CASE WHEN ok THEN _score ELSE 0 END WHERE id = s.id;
  IF ok AND _score >= 10000 AND live THEN
    SELECT * INTO p FROM public.profiles WHERE id = _caller AND NOT banned AND ff_uid IS NOT NULL;
    IF p.id IS NOT NULL AND (public.game_is_unlimited('ex-puzzle') OR NOT EXISTS (SELECT 1 FROM public.game_prizes WHERE user_id = _caller AND game = 'ex-puzzle' AND created_at > now() - interval '24 hours')) THEN
      INSERT INTO public.game_prizes(user_id, game, source_key, diamonds, ff_uid, nickname)
      VALUES (_caller, 'ex-puzzle', 'puzzle:' || s.id::text, 110, p.ff_uid, p.ff_nickname);
      won := true;
    END IF;
  END IF;
  RETURN jsonb_build_object('score', CASE WHEN ok THEN _score ELSE 0 END, 'verified', ok, 'test', NOT live, 'prize', won);
END $$;
REVOKE ALL ON FUNCTION public.settle_puzzle(uuid, uuid, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_puzzle(uuid, uuid, integer, integer) TO service_role;
-- puzzle:end

-- The wallet, its admin check and the play counter each repeat the list of games that pay diamonds: extend every copy.
DO $$
DECLARE r record; old_list text := $q$IN('lucky-wheel','diamond-racing','ex-runner','ex-jump','ex-dash','ex-swing')$q$; new_list text := $q$IN('lucky-wheel','diamond-racing','ex-runner','ex-jump','ex-dash','ex-swing','ex-puzzle')$q$; n integer := 0;
BEGIN
  FOR r IN SELECT p.proname, pg_get_functiondef(p.oid) AS def FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace
    WHERE s.nspname = 'public' AND p.proname IN ('wallet_summary','admin_wallet_audit','wallet_bank_reward','wallet_players','wallet_bank_all','wallet_credit_pending') LOOP
    IF position(old_list IN r.def) = 0 THEN RAISE EXCEPTION 'Game list not found in %', r.proname; END IF;
    EXECUTE replace(r.def, old_list, new_list);
    n := n + 1;
  END LOOP;
  IF n <> 6 THEN RAISE EXCEPTION 'Expected 6 wallet functions, found %', n; END IF;
  SELECT pg_get_functiondef(p.oid) INTO r.def FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace WHERE s.nspname = 'public' AND p.proname = 'record_game_play';
  IF position($q$('lucky-wheel','diamond-racing','piano-tiles','ex-runner','ex-jump','ex-dash','ex-swing')$q$ IN r.def) = 0 THEN RAISE EXCEPTION 'Game list not found in record_game_play'; END IF;
  EXECUTE replace(r.def, $q$('lucky-wheel','diamond-racing','piano-tiles','ex-runner','ex-jump','ex-dash','ex-swing')$q$, $q$('lucky-wheel','diamond-racing','piano-tiles','ex-runner','ex-jump','ex-dash','ex-swing','ex-puzzle')$q$);
END $$;

DROP TRIGGER IF EXISTS game_prize_auto_bank ON public.game_prizes;
CREATE CONSTRAINT TRIGGER game_prize_auto_bank AFTER INSERT ON public.game_prizes DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  WHEN (new.status = 'pending' AND NOT new.wallet_banked AND new.prize_label IS NULL AND new.game = ANY (ARRAY['lucky-wheel'::text, 'diamond-racing'::text, 'ex-runner'::text, 'ex-jump'::text, 'ex-dash'::text, 'ex-swing'::text, 'ex-puzzle'::text]))
  EXECUTE FUNCTION public.wallet_auto_bank_trigger();