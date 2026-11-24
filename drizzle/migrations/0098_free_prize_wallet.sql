ALTER TABLE public.game_prizes ADD COLUMN wallet_banked boolean NOT NULL DEFAULT false;
CREATE TABLE public.prize_wallets(user_id uuid PRIMARY KEY,balance integer NOT NULL DEFAULT 0 CHECK(balance>=0));
GRANT SELECT ON public.prize_wallets TO authenticated; GRANT ALL ON public.prize_wallets TO service_role; ALTER TABLE public.prize_wallets ENABLE ROW LEVEL SECURITY;
CREATE POLICY wallet_owner ON public.prize_wallets FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE TABLE public.prize_withdrawals(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL,amount integer NOT NULL CHECK(amount IN(500,1000,1500,2000,2500,6000)),ff_uid text NOT NULL,nickname text,avatar text,region text NOT NULL,status text NOT NULL DEFAULT 'pending' CHECK(status IN('pending','processing','delivered','rejected')),request_key uuid NOT NULL UNIQUE,assigned_admin uuid,reference text,created_at timestamptz NOT NULL DEFAULT now(),decided_at timestamptz);
GRANT SELECT ON public.prize_withdrawals TO authenticated; GRANT ALL ON public.prize_withdrawals TO service_role; ALTER TABLE public.prize_withdrawals ENABLE ROW LEVEL SECURITY;
CREATE POLICY withdrawal_read ON public.prize_withdrawals FOR SELECT TO authenticated USING(user_id=auth.uid() OR public.has_role(auth.uid(),'superadmin'));
CREATE INDEX withdrawal_owner ON public.prize_withdrawals(user_id,created_at DESC);
CREATE TABLE public.prize_wallet_ledger(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL,amount integer NOT NULL,kind text NOT NULL CHECK(kind IN('prize','withdrawal','refund')),prize_id uuid UNIQUE REFERENCES public.game_prizes(id),withdrawal_id uuid REFERENCES public.prize_withdrawals(id),created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(withdrawal_id,kind));
GRANT SELECT ON public.prize_wallet_ledger TO authenticated; GRANT ALL ON public.prize_wallet_ledger TO service_role; ALTER TABLE public.prize_wallet_ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY ledger_owner ON public.prize_wallet_ledger FOR SELECT TO authenticated USING(user_id=auth.uid()); CREATE INDEX wallet_ledger_owner ON public.prize_wallet_ledger(user_id,created_at DESC);
CREATE FUNCTION public.wallet_bank(_prize uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE me uuid:=auth.uid(); p public.game_prizes;
BEGIN
 PERFORM 1 FROM public.profiles WHERE id=me AND NOT banned FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 INSERT INTO public.prize_wallets(user_id) VALUES(me) ON CONFLICT DO NOTHING; PERFORM 1 FROM public.prize_wallets WHERE user_id=me FOR UPDATE;
 SELECT * INTO p FROM public.game_prizes WHERE id=_prize AND user_id=me FOR UPDATE;
 IF p.id IS NULL OR p.status<>'pending' OR p.prize_label IS NOT NULL OR p.game NOT IN('lucky-wheel','diamond-racing') THEN RAISE EXCEPTION 'Prize unavailable'; END IF;
 IF p.wallet_banked THEN RETURN true; END IF;
 IF EXISTS(SELECT 1 FROM public.game_reward_orders WHERE user_id=me AND source_id=p.source_key) THEN RAISE EXCEPTION 'Supplier managed prize'; END IF;
 UPDATE public.game_prizes SET wallet_banked=true WHERE id=p.id;
 INSERT INTO public.prize_wallet_ledger(user_id,amount,kind,prize_id) VALUES(me,p.diamonds,'prize',p.id);
 UPDATE public.prize_wallets SET balance=balance+p.diamonds WHERE user_id=me; RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.wallet_bank(uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.wallet_bank(uuid) TO authenticated;
CREATE FUNCTION public.wallet_withdraw(_amount integer,_uid text,_key uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE me uuid:=auth.uid(); p public.profiles; b integer; rid uuid;
BEGIN
 SELECT * INTO p FROM public.profiles WHERE id=me AND NOT banned FOR UPDATE;
 IF p.id IS NULL OR p.ff_status<>'verified' OR p.ff_uid IS NULL OR p.ff_region IS NULL OR _uid IS DISTINCT FROM p.ff_uid THEN RAISE EXCEPTION 'Verify account'; END IF;
 SELECT id INTO rid FROM public.prize_withdrawals WHERE request_key=_key AND user_id=me; IF rid IS NOT NULL THEN RETURN rid; END IF;
 IF _amount IS NULL OR _amount NOT IN(500,1000,1500,2000,2500,6000) OR _key IS NULL THEN RAISE EXCEPTION 'Invalid package'; END IF;
 SELECT balance INTO b FROM public.prize_wallets WHERE user_id=me FOR UPDATE; IF b IS NULL OR b<_amount THEN RAISE EXCEPTION 'Insufficient balance'; END IF;
 INSERT INTO public.prize_withdrawals(user_id,amount,ff_uid,nickname,avatar,region,request_key) VALUES(me,_amount,p.ff_uid,p.ff_nickname,p.avatar_url,p.ff_region,_key) RETURNING id INTO rid;
 UPDATE public.prize_wallets SET balance=balance-_amount WHERE user_id=me;
 INSERT INTO public.prize_wallet_ledger(user_id,amount,kind,withdrawal_id) VALUES(me,-_amount,'withdrawal',rid); RETURN rid;
END $$;
REVOKE ALL ON FUNCTION public.wallet_withdraw(integer,text,uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.wallet_withdraw(integer,text,uuid) TO authenticated;
CREATE FUNCTION public.wallet_decide(_id uuid,_action text,_reference text DEFAULT NULL) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE w public.prize_withdrawals;
BEGIN
 IF NOT public.has_role(auth.uid(),'superadmin') THEN RAISE EXCEPTION 'Forbidden'; END IF;
 SELECT * INTO w FROM public.prize_withdrawals WHERE id=_id FOR UPDATE; IF w.id IS NULL THEN RETURN false; END IF;
 IF _action='claim' AND w.status='pending' THEN UPDATE public.prize_withdrawals SET status='processing',assigned_admin=auth.uid() WHERE id=w.id; RETURN true;
 ELSIF _action='complete' AND w.status='processing' AND w.assigned_admin=auth.uid() AND length(trim(_reference)) BETWEEN 3 AND 200 THEN UPDATE public.prize_withdrawals SET status='delivered',reference=trim(_reference),decided_at=now() WHERE id=w.id; RETURN true;
 ELSIF _action='reject' AND w.status='pending' THEN
  PERFORM 1 FROM public.prize_wallets WHERE user_id=w.user_id FOR UPDATE;
  UPDATE public.prize_withdrawals SET status='rejected',assigned_admin=auth.uid(),reference=_reference,decided_at=now() WHERE id=w.id;
  INSERT INTO public.prize_wallet_ledger(user_id,amount,kind,withdrawal_id) VALUES(w.user_id,w.amount,'refund',w.id);
  UPDATE public.prize_wallets SET balance=balance+w.amount WHERE user_id=w.user_id; RETURN true;
 END IF; RETURN false;
END $$;
REVOKE ALL ON FUNCTION public.wallet_decide(uuid,text,text) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.wallet_decide(uuid,text,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.mark_game_prize_delivered(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN IF NOT public.has_role(auth.uid(),'superadmin') THEN RAISE EXCEPTION 'Forbidden'; END IF; UPDATE public.game_prizes SET status='delivered',delivered_at=now(),delivered_by=auth.uid() WHERE id=_id AND status='pending' AND NOT wallet_banked; IF NOT FOUND THEN RAISE EXCEPTION 'Prize banked or already delivered'; END IF; END $$;