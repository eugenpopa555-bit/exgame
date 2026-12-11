-- A game the owner switched to unlimited attempts pays every verified win; the one-prize-per-24-hours rule stays for daily games.
DO $$
DECLARE r record; g text; old_rule text; n integer := 0;
BEGIN
  FOR r IN SELECT p.proname, pg_get_functiondef(p.oid) AS def FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace
    WHERE s.nspname = 'public' AND p.proname IN ('settle_runner','settle_jump','settle_dash','settle_swing') LOOP
    g := 'ex-' || substr(r.proname, 8);
    old_rule := format($q$NOT EXISTS (SELECT 1 FROM public.game_prizes WHERE user_id = _caller AND game = '%s' AND created_at > now() - interval '24 hours')$q$, g);
    IF position(old_rule IN r.def) = 0 THEN RAISE EXCEPTION 'Daily prize rule not found in %', r.proname; END IF;
    IF position('game_is_unlimited' IN r.def) = 0 THEN
      EXECUTE replace(r.def, old_rule, format($q$(public.game_is_unlimited('%s') OR %s)$q$, g, old_rule));
    END IF;
    n := n + 1;
  END LOOP;
  IF n = 0 THEN RAISE EXCEPTION 'No score game settlement found'; END IF;
END $$;