-- The daily limit is enforced when an attempt starts (one start per 24 hours). The settle step used to
-- compare the previous prize with the finish time, so a player who started exactly 24 hours after the
-- previous start, but before the previous prize's timestamp plus 24 hours, won without being paid.
-- An attempt that was allowed to start now pays unless another prize was recorded after it started.
DO $$
DECLARE f record; def text; old text := 'created_at > now() - interval ''24 hours''';
BEGIN
  FOR f IN SELECT p.oid, p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
           WHERE n.nspname = 'public' AND p.proname IN ('settle_runner','settle_jump','settle_dash','settle_swing','settle_puzzle','settle_racing') LOOP
    def := pg_get_functiondef(f.oid);
    IF position(old IN def) = 0 THEN RAISE EXCEPTION 'daily rule not found in %', f.proname; END IF;
    EXECUTE replace(def, old, 'created_at > s.started_at');
  END LOOP;
END $$;