CREATE OR REPLACE FUNCTION public.wallet_credit_pending(_user uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE r record; total integer:=0;
BEGIN
 IF _user IS NULL THEN RETURN 0; END IF;
 PERFORM 1 FROM public.profiles WHERE id=_user AND NOT banned FOR UPDATE;
 IF NOT FOUND THEN RETURN 0; END IF;
 INSERT INTO public.prize_wallets(user_id) VALUES(_user) ON CONFLICT DO NOTHING;
 PERFORM 1 FROM public.prize_wallets WHERE user_id=_user FOR UPDATE;
 FOR r IN SELECT p.id,p.diamonds FROM public.game_prizes p
   WHERE p.user_id=_user AND p.status='pending' AND NOT p.wallet_banked AND p.prize_label IS NULL
     AND p.game IN('lucky-wheel','diamond-racing') AND p.diamonds>0
     AND NOT EXISTS(SELECT 1 FROM public.game_reward_orders o WHERE o.user_id=_user AND o.source_id=p.source_key)
   ORDER BY p.created_at FOR UPDATE OF p LOOP
  UPDATE public.game_prizes SET wallet_banked=true WHERE id=r.id;
  INSERT INTO public.prize_wallet_ledger(user_id,amount,kind,prize_id) VALUES(_user,r.diamonds,'prize',r.id);
  total:=total+r.diamonds;
 END LOOP;
 FOR r IN SELECT c.id,c.diamonds FROM public.activity_claims c
   WHERE c.user_id=_user AND c.status='pending' AND NOT c.wallet_banked AND c.diamonds=110 FOR UPDATE OF c LOOP
  UPDATE public.activity_claims SET wallet_banked=true WHERE id=r.id;
  INSERT INTO public.prize_wallet_ledger(user_id,amount,kind,activity_claim_id) VALUES(_user,r.diamonds,'prize',r.id);
  INSERT INTO public.activity_audit(actor_id,claim_id,action) VALUES(_user,r.id,'wallet_banked');
  total:=total+r.diamonds;
 END LOOP;
 IF total>0 THEN UPDATE public.prize_wallets SET balance=balance+total WHERE user_id=_user; END IF;
 RETURN total;
END $$;
REVOKE ALL ON FUNCTION public.wallet_credit_pending(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wallet_credit_pending(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.wallet_auto_bank_trigger() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 BEGIN
  PERFORM public.wallet_credit_pending(NEW.user_id);
 EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'wallet auto bank failed for %: %', NEW.user_id, SQLERRM;
 END;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.wallet_auto_bank_trigger() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS game_prize_auto_bank ON public.game_prizes;
CREATE CONSTRAINT TRIGGER game_prize_auto_bank AFTER INSERT ON public.game_prizes
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
 WHEN (NEW.status='pending' AND NOT NEW.wallet_banked AND NEW.prize_label IS NULL AND NEW.game IN('lucky-wheel','diamond-racing'))
 EXECUTE FUNCTION public.wallet_auto_bank_trigger();
DROP TRIGGER IF EXISTS activity_claim_auto_bank ON public.activity_claims;
CREATE CONSTRAINT TRIGGER activity_claim_auto_bank AFTER INSERT ON public.activity_claims
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
 WHEN (NEW.status='pending' AND NOT NEW.wallet_banked)
 EXECUTE FUNCTION public.wallet_auto_bank_trigger();

SELECT public.wallet_credit_pending(s.user_id) FROM (
 SELECT user_id FROM public.game_prizes WHERE status='pending' AND NOT wallet_banked AND prize_label IS NULL AND game IN('lucky-wheel','diamond-racing')
 UNION SELECT user_id FROM public.activity_claims WHERE status='pending' AND NOT wallet_banked
) s;

CREATE OR REPLACE FUNCTION public.admin_wallet_repair(_admin uuid,_target uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE total integer;
BEGIN
 IF NOT public.has_role(_admin,'superadmin') OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_admin AND NOT banned) THEN RAISE EXCEPTION 'Forbidden'; END IF;
 total:=public.wallet_credit_pending(_target);
 INSERT INTO public.audit_logs(admin_id,action,target,details) VALUES(_admin,'wallet_repair',_target::text,jsonb_build_object('credited',total));
 RETURN total;
END $$;
REVOKE ALL ON FUNCTION public.admin_wallet_repair(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_wallet_repair(uuid,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_wallet_audit(_admin uuid,_uid text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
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
  SELECT g.diamonds FROM public.game_prizes g WHERE g.user_id=p.id AND g.status='pending' AND NOT g.wallet_banked AND g.prize_label IS NULL AND g.game IN('lucky-wheel','diamond-racing')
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

 WITH prizes AS (SELECT g.* FROM public.game_prizes g WHERE g.user_id=p.id AND g.prize_label IS NULL AND g.game IN('lucky-wheel','diamond-racing')),
 orders AS (SELECT o.* FROM public.game_reward_orders o WHERE o.user_id=p.id AND NOT EXISTS(SELECT 1 FROM prizes g WHERE g.source_key=o.source_id)),
 activity AS (SELECT c.* FROM public.activity_claims c WHERE c.user_id=p.id AND c.status<>'rejected'),
 withdrawals AS (SELECT w.* FROM public.prize_withdrawals w WHERE w.user_id=p.id)
 SELECT jsonb_build_object(
  'player',jsonb_build_object('id',p.id,'uid',p.ff_uid,'nickname',p.ff_nickname,'level',p.ff_level,'avatar',p.avatar_url,'banned',p.banned),
  'balance',bal,
  'totalWon',coalesce((SELECT sum(diamonds) FROM prizes),0)+coalesce((SELECT sum(diamonds) FROM orders),0)+coalesce((SELECT sum(diamonds) FROM activity),0),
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
END $$;
REVOKE ALL ON FUNCTION public.admin_wallet_audit(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_wallet_audit(uuid,text) TO service_role;