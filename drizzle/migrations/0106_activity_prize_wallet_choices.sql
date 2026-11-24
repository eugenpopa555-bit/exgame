ALTER TABLE public.activity_claims ADD COLUMN wallet_banked boolean NOT NULL DEFAULT false;
ALTER TABLE public.prize_wallet_ledger ADD COLUMN activity_claim_id uuid UNIQUE REFERENCES public.activity_claims(id);

CREATE FUNCTION public.wallet_bank_reward(_prize uuid, _source text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE me uuid:=auth.uid(); p public.game_prizes; c public.activity_claims;
BEGIN
 PERFORM 1 FROM public.profiles WHERE id=me AND NOT banned FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 INSERT INTO public.prize_wallets(user_id) VALUES(me) ON CONFLICT DO NOTHING;
 PERFORM 1 FROM public.prize_wallets WHERE user_id=me FOR UPDATE;
 IF _source='game' THEN
  SELECT * INTO p FROM public.game_prizes WHERE id=_prize AND user_id=me FOR UPDATE;
  IF p.id IS NULL OR p.status<>'pending' OR p.prize_label IS NOT NULL OR p.game NOT IN('lucky-wheel','diamond-racing') OR p.diamonds<=0 THEN RAISE EXCEPTION 'Prize unavailable'; END IF;
  IF p.wallet_banked THEN RETURN true; END IF;
  IF EXISTS(SELECT 1 FROM public.game_reward_orders WHERE user_id=me AND source_id=p.source_key) THEN RAISE EXCEPTION 'Supplier managed prize'; END IF;
  UPDATE public.game_prizes SET wallet_banked=true WHERE id=p.id;
  INSERT INTO public.prize_wallet_ledger(user_id,amount,kind,prize_id) VALUES(me,p.diamonds,'prize',p.id);
  UPDATE public.prize_wallets SET balance=balance+p.diamonds WHERE user_id=me;
 ELSIF _source='activity' THEN
  SELECT * INTO c FROM public.activity_claims WHERE id=_prize AND user_id=me FOR UPDATE;
  IF c.id IS NULL OR c.status<>'pending' OR c.diamonds<>110 THEN RAISE EXCEPTION 'Prize unavailable'; END IF;
  IF c.wallet_banked THEN RETURN true; END IF;
  UPDATE public.activity_claims SET wallet_banked=true WHERE id=c.id;
  INSERT INTO public.prize_wallet_ledger(user_id,amount,kind,activity_claim_id) VALUES(me,c.diamonds,'prize',c.id);
  UPDATE public.prize_wallets SET balance=balance+c.diamonds WHERE user_id=me;
  INSERT INTO public.activity_audit(actor_id,claim_id,action) VALUES(me,c.id,'wallet_banked');
 ELSE RAISE EXCEPTION 'Invalid reward source';
 END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.wallet_bank_reward(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.wallet_bank_reward(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.wallet_bank(_prize uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ SELECT public.wallet_bank_reward(_prize,'game') $$;

CREATE FUNCTION public.guard_activity_wallet_reward() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF OLD.wallet_banked AND (NOT NEW.wallet_banked OR NEW.status IS DISTINCT FROM OLD.status OR NEW.diamonds IS DISTINCT FROM OLD.diamonds OR NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.ff_uid IS DISTINCT FROM OLD.ff_uid OR NEW.delivery_reference IS DISTINCT FROM OLD.delivery_reference OR NEW.decided_at IS DISTINCT FROM OLD.decided_at OR NEW.decided_by IS DISTINCT FROM OLD.decided_by) THEN RAISE EXCEPTION 'Prize already in wallet'; END IF;
 IF NEW.wallet_banked AND NOT OLD.wallet_banked AND (OLD.status<>'pending' OR NEW.status<>'pending') THEN RAISE EXCEPTION 'Prize unavailable'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_activity_wallet_reward() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER activity_wallet_reward_guard BEFORE UPDATE ON public.activity_claims FOR EACH ROW EXECUTE FUNCTION public.guard_activity_wallet_reward();

CREATE OR REPLACE FUNCTION public.wallet_summary() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE me uuid:=auth.uid(); result jsonb;
BEGIN
 IF me IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=me AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 WITH prizes AS (
  SELECT p.*,EXISTS(SELECT 1 FROM public.game_reward_orders o WHERE o.user_id=me AND o.source_id=p.source_key) AS managed
  FROM public.game_prizes p WHERE p.user_id=me AND p.prize_label IS NULL AND p.game IN('lucky-wheel','diamond-racing')
 ), orders AS (
  SELECT o.* FROM public.game_reward_orders o WHERE o.user_id=me AND NOT EXISTS(SELECT 1 FROM prizes p WHERE p.source_key=o.source_id)
 ), activity AS (SELECT c.* FROM public.activity_claims c WHERE c.user_id=me AND c.status<>'rejected'),
 withdrawals AS (SELECT w.* FROM public.prize_withdrawals w WHERE w.user_id=me),
 available AS (
  SELECT id,game,diamonds,prize_label,created_at,'game'::text AS source FROM prizes WHERE status='pending' AND NOT wallet_banked AND NOT managed
  UNION ALL
  SELECT id,'activity-calendar'::text,diamonds,NULL::text,requested_at,'activity'::text FROM activity WHERE status='pending' AND NOT wallet_banked
 )
 SELECT jsonb_build_object(
  'balance',coalesce((SELECT balance FROM public.prize_wallets WHERE user_id=me),0),
  'totalWon',coalesce((SELECT sum(diamonds) FROM prizes),0)+coalesce((SELECT sum(diamonds) FROM orders),0)+coalesce((SELECT sum(diamonds) FROM activity),0),
  'unbanked',coalesce((SELECT sum(diamonds) FROM available),0),
  'reserved',coalesce((SELECT sum(amount) FROM withdrawals WHERE status IN('pending','processing')),0),
  'delivered',coalesce((SELECT sum(diamonds) FROM prizes p WHERE NOT p.wallet_banked AND (p.status='delivered' OR (p.managed AND EXISTS(SELECT 1 FROM public.game_reward_orders o WHERE o.user_id=me AND o.source_id=p.source_key AND o.status='delivered')))),0)+coalesce((SELECT sum(diamonds) FROM orders WHERE status='delivered'),0)+coalesce((SELECT sum(amount) FROM withdrawals WHERE status='delivered'),0)+coalesce((SELECT sum(diamonds) FROM activity WHERE status='delivered' AND NOT wallet_banked),0),
  'managedPending',coalesce((SELECT sum(diamonds) FROM prizes p WHERE p.status='pending' AND NOT p.wallet_banked AND p.managed AND NOT EXISTS(SELECT 1 FROM public.game_reward_orders o WHERE o.user_id=me AND o.source_id=p.source_key AND o.status='delivered')),0)+coalesce((SELECT sum(diamonds) FROM orders WHERE status<>'delivered'),0)+coalesce((SELECT sum(diamonds) FROM activity WHERE status='review' AND NOT wallet_banked),0),
  'prizes',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC,x.id) FROM (SELECT * FROM available ORDER BY created_at DESC,id LIMIT 100) x),'[]'::jsonb),
  'vouchers',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC) FROM (SELECT id,game,diamonds,prize_label,created_at,'game'::text AS source FROM public.game_prizes WHERE user_id=me AND prize_label IS NOT NULL AND status='pending' AND NOT wallet_banked ORDER BY created_at DESC,id LIMIT 100) x),'[]'::jsonb)
 ) INTO result;
 RETURN result;
END $$;

CREATE OR REPLACE FUNCTION public.wallet_players(_query text DEFAULT '', _offset integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb; term text:=left(trim(coalesce(_query,'')),40); start_at integer:=greatest(coalesce(_offset,0),0);
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 WITH eligible AS (
  SELECT p.id,p.ff_uid,p.ff_nickname,p.ff_level,p.ff_region,p.avatar_url FROM public.profiles p
  WHERE NOT p.banned AND (term='' OR position(lower(term) IN lower(coalesce(p.ff_nickname,'')))>0 OR position(term IN coalesce(p.ff_uid,''))>0)
 ), page AS (SELECT * FROM eligible ORDER BY lower(coalesce(ff_nickname,'')),id LIMIT 40 OFFSET start_at),
 real_prizes AS (
  SELECT p.user_id,p.source_key,p.diamonds FROM public.game_prizes p JOIN page ON page.id=p.user_id WHERE p.prize_label IS NULL AND p.game IN('lucky-wheel','diamond-racing')
 ), wins AS (
  SELECT user_id,diamonds FROM real_prizes
  UNION ALL SELECT o.user_id,o.diamonds FROM public.game_reward_orders o JOIN page ON page.id=o.user_id WHERE NOT EXISTS(SELECT 1 FROM real_prizes p WHERE p.user_id=o.user_id AND p.source_key=o.source_id)
  UNION ALL SELECT c.user_id,c.diamonds FROM public.activity_claims c JOIN page ON page.id=c.user_id WHERE c.status<>'rejected'
 ), totals AS (SELECT user_id,sum(diamonds)::bigint AS total FROM wins GROUP BY user_id)
 SELECT jsonb_build_object(
  'total',(SELECT count(*) FROM eligible),
  'players',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'uid',p.ff_uid,'nickname',p.ff_nickname,'level',p.ff_level,'region',p.ff_region,'avatar',p.avatar_url,'totalWon',coalesce(t.total,0)) ORDER BY lower(coalesce(p.ff_nickname,'')),p.id) FROM page p LEFT JOIN totals t ON t.user_id=p.id),'[]'::jsonb),
  'nextOffset',CASE WHEN start_at+40<(SELECT count(*) FROM eligible) THEN start_at+40 ELSE NULL END
 ) INTO result;
 RETURN result;
END $$;