-- Diamonds exchanged from tickets count in every 'total won' figure, next to entry-spin diamonds.
CREATE OR REPLACE FUNCTION public.admin_wallet_audit(_admin uuid, _uid text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE p public.profiles; bal integer; led bigint; n bigint; s bigint; issues jsonb:='[]'::jsonb; result jsonb;
BEGIN
 IF NOT public.has_role(_admin,'superadmin') OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_admin AND NOT banned) THEN RAISE EXCEPTION 'Forbidden'; END IF;
 SELECT * INTO p FROM public.profiles WHERE ff_uid=trim(coalesce(_uid,'')) ORDER BY created_at LIMIT 1;
 IF p.id IS NULL THEN RETURN NULL; END IF;
 SELECT balance INTO bal FROM public.prize_wallets WHERE user_id=p.id; bal:=coalesce(bal,0);
 SELECT coalesce(sum(amount),0) INTO led FROM public.prize_wallet_ledger WHERE user_id=p.id;

 IF p.banned THEN issues:=issues||jsonb_build_object('code','banned','count',1,'amount',0); END IF;
 IF p.ff_status IS DISTINCT FROM 'verified' OR p.ff_region IS NULL THEN issues:=issues||jsonb_build_object('code','unverified','count',1,'amount',0); END IF;
 IF bal<>led THEN issues:=issues||jsonb_build_object('code','balance_mismatch','count',1,'amount',bal-led); END IF;
 IF bal<0 THEN issues:=issues||jsonb_build_object('code','negative_balance','count',1,'amount',bal); END IF;

 SELECT count(*),coalesce(sum(diamonds),0) INTO n,s FROM (
  SELECT g.diamonds FROM public.game_prizes g WHERE g.user_id=p.id AND g.status='pending' AND NOT g.wallet_banked AND g.prize_label IS NULL AND g.game IN('lucky-wheel','diamond-racing','ex-runner','ex-jump','ex-dash','ex-swing','ex-puzzle')
    AND NOT EXISTS(SELECT 1 FROM public.game_reward_orders o WHERE o.user_id=p.id AND o.source_id=g.source_key)
  UNION ALL SELECT c.diamonds FROM public.activity_claims c WHERE c.user_id=p.id AND c.status='pending' AND NOT c.wallet_banked) x;
 IF n>0 THEN issues:=issues||jsonb_build_object('code','not_banked','count',n,'amount',s); END IF;

 SELECT count(*),coalesce(sum(diamonds),0) INTO n,s FROM (
  SELECT g.diamonds FROM public.game_prizes g WHERE g.user_id=p.id AND g.wallet_banked AND NOT EXISTS(SELECT 1 FROM public.prize_wallet_ledger l WHERE l.prize_id=g.id AND l.kind='prize')
  UNION ALL SELECT c.diamonds FROM public.activity_claims c WHERE c.user_id=p.id AND c.wallet_banked AND NOT EXISTS(SELECT 1 FROM public.prize_wallet_ledger l WHERE l.activity_claim_id=c.id AND l.kind='prize')) x;
 IF n>0 THEN issues:=issues||jsonb_build_object('code','flag_without_credit','count',n,'amount',s); END IF;

 SELECT count(*),coalesce(sum(l.amount),0) INTO n,s FROM public.prize_wallet_ledger l
  WHERE l.user_id=p.id AND l.kind='prize' AND (
   (l.prize_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.game_prizes g WHERE g.id=l.prize_id AND g.wallet_banked AND g.user_id=p.id))
   OR (l.activity_claim_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.activity_claims c WHERE c.id=l.activity_claim_id AND c.wallet_banked AND c.user_id=p.id))
   OR (l.prize_id IS NULL AND l.activity_claim_id IS NULL));
 IF n>0 THEN issues:=issues||jsonb_build_object('code','credit_without_prize','count',n,'amount',s); END IF;

 SELECT count(*),coalesce(sum(diamonds),0) INTO n,s FROM (
  SELECT g.diamonds FROM public.game_prizes g WHERE g.user_id=p.id AND g.wallet_banked AND g.status='delivered'
  UNION ALL SELECT c.diamonds FROM public.activity_claims c WHERE c.user_id=p.id AND c.wallet_banked AND c.status='delivered') x;
 IF n>0 THEN issues:=issues||jsonb_build_object('code','paid_twice','count',n,'amount',s); END IF;

 SELECT count(*),coalesce(sum(w.amount),0) INTO n,s FROM public.prize_withdrawals w WHERE w.user_id=p.id
  AND NOT EXISTS(SELECT 1 FROM public.prize_wallet_ledger l WHERE l.withdrawal_id=w.id AND l.kind='withdrawal');
 IF n>0 THEN issues:=issues||jsonb_build_object('code','withdrawal_without_debit','count',n,'amount',s); END IF;
 SELECT count(*),coalesce(sum(w.amount),0) INTO n,s FROM public.prize_withdrawals w WHERE w.user_id=p.id AND w.status='rejected'
  AND NOT EXISTS(SELECT 1 FROM public.prize_wallet_ledger l WHERE l.withdrawal_id=w.id AND l.kind='refund');
 IF n>0 THEN issues:=issues||jsonb_build_object('code','refund_missing','count',n,'amount',s); END IF;
 SELECT count(*),coalesce(sum(o.diamonds),0) INTO n,s FROM public.game_reward_orders o WHERE o.user_id=p.id AND o.status<>'delivered';
 IF n>0 THEN issues:=issues||jsonb_build_object('code','supplier_open','count',n,'amount',s); END IF;

 WITH prizes AS (SELECT g.* FROM public.game_prizes g WHERE g.user_id=p.id AND g.prize_label IS NULL AND g.game IN('lucky-wheel','diamond-racing','ex-runner','ex-jump','ex-dash','ex-swing','ex-puzzle')),
 orders AS (SELECT o.* FROM public.game_reward_orders o WHERE o.user_id=p.id AND NOT EXISTS(SELECT 1 FROM prizes g WHERE g.source_key=o.source_id)),
 activity AS (SELECT c.* FROM public.activity_claims c WHERE c.user_id=p.id AND c.status<>'rejected'),
 withdrawals AS (SELECT w.* FROM public.prize_withdrawals w WHERE w.user_id=p.id)
 SELECT jsonb_build_object(
  'player',jsonb_build_object('id',p.id,'uid',p.ff_uid,'nickname',p.ff_nickname,'level',p.ff_level,'avatar',p.avatar_url,'banned',p.banned),
  'balance',bal,
  'totalWon',coalesce((SELECT sum(diamonds) FROM prizes),0)+coalesce((SELECT sum(diamonds) FROM orders),0)+coalesce((SELECT sum(diamonds) FROM activity),0)+coalesce((SELECT sum(amount) FROM public.prize_wallet_ledger l WHERE l.user_id=p.id AND l.kind IN('entry_spin','ticket_exchange')),0),
  'credited',coalesce((SELECT sum(amount) FROM public.prize_wallet_ledger l WHERE l.user_id=p.id AND l.kind='prize'),0),
  'toSend',coalesce((SELECT sum(amount) FROM withdrawals WHERE status IN('pending','processing')),0),
  'sent',coalesce((SELECT sum(amount) FROM withdrawals WHERE status='delivered'),0)+coalesce((SELECT sum(diamonds) FROM prizes WHERE status='delivered' AND NOT wallet_banked),0)+coalesce((SELECT sum(diamonds) FROM orders WHERE status='delivered'),0)+coalesce((SELECT sum(diamonds) FROM activity WHERE status='delivered' AND NOT wallet_banked),0),
  'vouchersPending',(SELECT count(*) FROM public.game_prizes g WHERE g.user_id=p.id AND g.prize_label IS NOT NULL AND g.status='pending'),
  'giftPending',(SELECT g.diamonds FROM public.wheel_gifts g WHERE g.ff_uid=p.ff_uid AND g.claimed_at IS NULL),
  'issues',issues,
  'prizes',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC) FROM (
    SELECT g.id,g.game,g.diamonds,g.prize_label AS label,g.status,g.wallet_banked AS banked,g.created_at FROM public.game_prizes g WHERE g.user_id=p.id
    UNION ALL SELECT c.id,'activity-calendar',c.diamonds,NULL,c.status,c.wallet_banked,c.requested_at FROM public.activity_claims c WHERE c.user_id=p.id
    ORDER BY created_at DESC LIMIT 100) x),'[]'::jsonb),
  'withdrawals',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC) FROM (SELECT w.id,w.amount,w.status,w.created_at FROM withdrawals w ORDER BY w.created_at DESC LIMIT 50) x),'[]'::jsonb)
 ) INTO result;
 RETURN result;
END $function$;

CREATE OR REPLACE FUNCTION public.wallet_players(_query text DEFAULT ''::text, _offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result jsonb; term text:=left(trim(coalesce(_query,'')),40); start_at integer:=greatest(coalesce(_offset,0),0);
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 WITH eligible AS (
  SELECT p.id,p.ff_uid,p.ff_nickname,p.ff_level,p.ff_region,p.avatar_url FROM public.profiles p
  WHERE NOT p.banned AND (term='' OR position(lower(term) IN lower(coalesce(p.ff_nickname,'')))>0 OR position(term IN coalesce(p.ff_uid,''))>0)
 ), page AS (SELECT * FROM eligible ORDER BY lower(coalesce(ff_nickname,'')),id LIMIT 40 OFFSET start_at),
 real_prizes AS (
  SELECT p.user_id,p.source_key,p.diamonds FROM public.game_prizes p JOIN page ON page.id=p.user_id WHERE p.prize_label IS NULL AND p.game IN('lucky-wheel','diamond-racing','ex-runner','ex-jump','ex-dash','ex-swing','ex-puzzle')
 ), wins AS (
  SELECT user_id,diamonds FROM real_prizes
  UNION ALL SELECT o.user_id,o.diamonds FROM public.game_reward_orders o JOIN page ON page.id=o.user_id WHERE NOT EXISTS(SELECT 1 FROM real_prizes p WHERE p.user_id=o.user_id AND p.source_key=o.source_id)
  UNION ALL SELECT c.user_id,c.diamonds FROM public.activity_claims c JOIN page ON page.id=c.user_id WHERE c.status<>'rejected'
  UNION ALL SELECT l.user_id,l.amount FROM public.prize_wallet_ledger l JOIN page ON page.id=l.user_id WHERE l.kind IN('entry_spin','ticket_exchange')
 ), totals AS (SELECT user_id,sum(diamonds)::bigint AS total FROM wins GROUP BY user_id)
 SELECT jsonb_build_object(
  'total',(SELECT count(*) FROM eligible),
  'players',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'uid',p.ff_uid,'nickname',p.ff_nickname,'level',p.ff_level,'region',p.ff_region,'avatar',p.avatar_url,'totalWon',coalesce(t.total,0)) ORDER BY lower(coalesce(p.ff_nickname,'')),p.id) FROM page p LEFT JOIN totals t ON t.user_id=p.id),'[]'::jsonb),
  'nextOffset',CASE WHEN start_at+40<(SELECT count(*) FROM eligible) THEN start_at+40 ELSE NULL END
 ) INTO result;
 RETURN result;
END $function$;

CREATE OR REPLACE FUNCTION public.wallet_summary()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE me uuid:=auth.uid(); result jsonb;
BEGIN
 IF me IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=me AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 WITH prizes AS (
  SELECT p.*,EXISTS(SELECT 1 FROM public.game_reward_orders o WHERE o.user_id=me AND o.source_id=p.source_key) AS managed
  FROM public.game_prizes p WHERE p.user_id=me AND p.prize_label IS NULL AND p.game IN('lucky-wheel','diamond-racing','ex-runner','ex-jump','ex-dash','ex-swing','ex-puzzle')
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
  'totalWon',coalesce((SELECT sum(diamonds) FROM prizes),0)+coalesce((SELECT sum(diamonds) FROM orders),0)+coalesce((SELECT sum(diamonds) FROM activity),0)+coalesce((SELECT sum(amount) FROM public.prize_wallet_ledger WHERE user_id=me AND kind IN('entry_spin','ticket_exchange')),0),
  'unbanked',coalesce((SELECT sum(diamonds) FROM available),0),
  'reserved',coalesce((SELECT sum(amount) FROM withdrawals WHERE status IN('pending','processing')),0),
  'delivered',coalesce((SELECT sum(diamonds) FROM prizes p WHERE NOT p.wallet_banked AND (p.status='delivered' OR (p.managed AND EXISTS(SELECT 1 FROM public.game_reward_orders o WHERE o.user_id=me AND o.source_id=p.source_key AND o.status='delivered')))),0)+coalesce((SELECT sum(diamonds) FROM orders WHERE status='delivered'),0)+coalesce((SELECT sum(amount) FROM withdrawals WHERE status='delivered'),0)+coalesce((SELECT sum(diamonds) FROM activity WHERE status='delivered' AND NOT wallet_banked),0),
  'managedPending',coalesce((SELECT sum(diamonds) FROM prizes p WHERE p.status='pending' AND NOT p.wallet_banked AND p.managed AND NOT EXISTS(SELECT 1 FROM public.game_reward_orders o WHERE o.user_id=me AND o.source_id=p.source_key AND o.status='delivered')),0)+coalesce((SELECT sum(diamonds) FROM orders WHERE status<>'delivered'),0)+coalesce((SELECT sum(diamonds) FROM activity WHERE status='review' AND NOT wallet_banked),0),
  'prizes',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC,x.id) FROM (SELECT * FROM available ORDER BY created_at DESC,id LIMIT 100) x),'[]'::jsonb),
  'vouchers',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC) FROM (SELECT id,game,diamonds,prize_label,created_at,'game'::text AS source FROM public.game_prizes WHERE user_id=me AND prize_label IS NOT NULL AND status='pending' AND NOT wallet_banked ORDER BY created_at DESC,id LIMIT 100) x),'[]'::jsonb)
 ) INTO result;
 RETURN result;
END $function$;

