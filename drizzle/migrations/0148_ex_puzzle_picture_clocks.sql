-- puzzle2:begin
-- Service-only: the server replays the moves and passes the score it computed itself.
CREATE OR REPLACE FUNCTION public.settle_puzzle(_caller uuid, _session uuid, _score integer, _moves integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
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
  -- The picture clocks add up to 23.5 minutes; with the pauses between pictures and the time for the report to arrive the whole run
  -- has 24.5 real minutes, and nobody moves pieces faster than five per second.
  ok := _score >= 0 AND _moves >= 0
    AND now() - s.started_at <= interval '24 minutes 30 seconds'
    AND _moves::numeric * 0.2 <= extract(epoch FROM now() - s.started_at) + 2;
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
-- puzzle2:end