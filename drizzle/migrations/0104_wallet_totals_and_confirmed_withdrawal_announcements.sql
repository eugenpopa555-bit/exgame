CREATE INDEX IF NOT EXISTS game_prizes_wallet_owner ON public.game_prizes(user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS game_reward_orders_wallet_owner ON public.game_reward_orders(user_id,source_id);

CREATE FUNCTION public.wallet_summary() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE me uuid:=auth.uid(); result jsonb;
BEGIN
 IF me IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=me AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 WITH prizes AS (
  SELECT p.*,EXISTS(SELECT 1 FROM public.game_reward_orders o WHERE o.user_id=me AND o.source_id=p.source_key) AS managed
  FROM public.game_prizes p WHERE p.user_id=me AND p.prize_label IS NULL AND p.game IN('lucky-wheel','diamond-racing')
 ), orders AS (
  SELECT o.* FROM public.game_reward_orders o WHERE o.user_id=me AND NOT EXISTS(SELECT 1 FROM prizes p WHERE p.source_key=o.source_id)
 ), withdrawals AS (SELECT w.* FROM public.prize_withdrawals w WHERE w.user_id=me)
 SELECT jsonb_build_object(
  'balance',coalesce((SELECT balance FROM public.prize_wallets WHERE user_id=me),0),
  'totalWon',coalesce((SELECT sum(diamonds) FROM prizes),0)+coalesce((SELECT sum(diamonds) FROM orders),0),
  'unbanked',coalesce((SELECT sum(diamonds) FROM prizes WHERE status='pending' AND NOT wallet_banked AND NOT managed),0),
  'reserved',coalesce((SELECT sum(amount) FROM withdrawals WHERE status IN('pending','processing')),0),
  'delivered',coalesce((SELECT sum(diamonds) FROM prizes p WHERE NOT p.wallet_banked AND (p.status='delivered' OR (p.managed AND EXISTS(SELECT 1 FROM public.game_reward_orders o WHERE o.user_id=me AND o.source_id=p.source_key AND o.status='delivered')))),0)+coalesce((SELECT sum(diamonds) FROM orders WHERE status='delivered'),0)+coalesce((SELECT sum(amount) FROM withdrawals WHERE status='delivered'),0),
  'managedPending',coalesce((SELECT sum(diamonds) FROM prizes p WHERE p.status='pending' AND NOT p.wallet_banked AND p.managed AND NOT EXISTS(SELECT 1 FROM public.game_reward_orders o WHERE o.user_id=me AND o.source_id=p.source_key AND o.status='delivered')),0)+coalesce((SELECT sum(diamonds) FROM orders WHERE status<>'delivered'),0),
  'prizes',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC) FROM (SELECT id,game,diamonds,prize_label,created_at FROM prizes WHERE status='pending' AND NOT wallet_banked AND NOT managed ORDER BY created_at DESC,id LIMIT 100) x),'[]'::jsonb),
  'vouchers',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC) FROM (SELECT id,game,diamonds,prize_label,created_at FROM public.game_prizes WHERE user_id=me AND prize_label IS NOT NULL AND status='pending' AND NOT wallet_banked ORDER BY created_at DESC,id LIMIT 100) x),'[]'::jsonb)
 ) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.wallet_summary() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.wallet_summary() TO authenticated;

ALTER TABLE public.telegram_deliveries ADD COLUMN withdrawal_id uuid REFERENCES public.prize_withdrawals(id);
CREATE INDEX telegram_withdrawal_source ON public.telegram_deliveries(withdrawal_id) WHERE withdrawal_id IS NOT NULL;

CREATE FUNCTION public.withdrawal_telegram_allowed(_withdrawal uuid,_user uuid,_chat bigint) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.prize_withdrawals w WHERE w.id=_withdrawal AND w.status='delivered' AND w.decided_at IS NOT NULL AND w.assigned_admin IS NOT NULL AND length(trim(w.reference)) BETWEEN 3 AND 200)
 AND EXISTS(SELECT 1 FROM public.telegram_links l JOIN public.profiles p ON p.id=l.user_id WHERE l.user_id=_user AND l.chat_id=_chat AND NOT p.banned)
$$;
REVOKE ALL ON FUNCTION public.withdrawal_telegram_allowed(uuid,uuid,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.withdrawal_telegram_allowed(uuid,uuid,bigint) TO service_role;

CREATE FUNCTION public.enqueue_withdrawal_telegram() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE nick text;
BEGIN
 IF NEW.status<>'delivered' OR OLD.status='delivered' OR NEW.decided_at IS NULL OR NEW.assigned_admin IS NULL OR length(trim(coalesce(NEW.reference,''))) NOT BETWEEN 3 AND 200 THEN RETURN NEW; END IF;
 nick:=left(coalesce(nullif(trim(NEW.nickname),''),'EX GAMING'),80);
 INSERT INTO public.telegram_deliveries(user_id,chat_id,event_key,body_ro,body_ru,destination_path,withdrawal_id)
 SELECT l.user_id,l.chat_id,'wallet-withdrawal:'||NEW.id::text,
  '💎 '||nick||' a extras '||NEW.amount::text||' diamante din portofelul EX GAMING! Livrarea a fost confirmată de administrator.',
  '💎 '||nick||' вывел(а) '||NEW.amount::text||' алмазов из кошелька EX GAMING! Доставка подтверждена администратором.',
  '/gaming',NEW.id
 FROM public.telegram_links l JOIN public.profiles p ON p.id=l.user_id WHERE NOT p.banned
 ON CONFLICT(user_id,event_key) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.enqueue_withdrawal_telegram() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER confirmed_withdrawal_telegram AFTER UPDATE OF status ON public.prize_withdrawals FOR EACH ROW EXECUTE FUNCTION public.enqueue_withdrawal_telegram();

CREATE FUNCTION public.guard_withdrawal_telegram() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.withdrawal_id IS NOT NULL AND NOT public.withdrawal_telegram_allowed(NEW.withdrawal_id,NEW.user_id,NEW.chat_id) THEN
  IF TG_OP='INSERT' THEN RETURN NULL; END IF;
  NEW.status:='skipped';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_withdrawal_telegram() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER withdrawal_telegram_guard BEFORE INSERT OR UPDATE ON public.telegram_deliveries FOR EACH ROW EXECUTE FUNCTION public.guard_withdrawal_telegram();