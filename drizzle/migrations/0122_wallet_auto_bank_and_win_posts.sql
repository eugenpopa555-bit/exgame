CREATE FUNCTION public.wallet_bank_all() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE me uuid:=auth.uid(); r record; total integer:=0;
BEGIN
 IF me IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=me AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 FOR r IN SELECT p.id,p.diamonds FROM public.game_prizes p
   WHERE p.user_id=me AND p.status='pending' AND NOT p.wallet_banked AND p.prize_label IS NULL
     AND p.game IN('lucky-wheel','diamond-racing') AND p.diamonds>0
     AND NOT EXISTS(SELECT 1 FROM public.game_reward_orders o WHERE o.user_id=me AND o.source_id=p.source_key)
   ORDER BY p.created_at LOOP
  PERFORM public.wallet_bank_reward(r.id,'game'); total:=total+r.diamonds;
 END LOOP;
 FOR r IN SELECT c.id,c.diamonds FROM public.activity_claims c
   WHERE c.user_id=me AND c.status='pending' AND NOT c.wallet_banked AND c.diamonds=110 LOOP
  PERFORM public.wallet_bank_reward(r.id,'activity'); total:=total+r.diamonds;
 END LOOP;
 RETURN total;
END $$;
REVOKE ALL ON FUNCTION public.wallet_bank_all() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.wallet_bank_all() TO authenticated;

ALTER TABLE public.prize_withdrawals ADD COLUMN win_post_id uuid;

CREATE FUNCTION public.wallet_link_win_post(_withdrawal uuid,_item uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE me uuid:=auth.uid(); w public.prize_withdrawals;
BEGIN
 IF me IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=me AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 SELECT * INTO w FROM public.prize_withdrawals WHERE id=_withdrawal AND user_id=me FOR UPDATE;
 IF w.id IS NULL OR w.status='rejected' THEN RAISE EXCEPTION 'Withdrawal unavailable'; END IF;
 IF w.win_post_id IS NOT NULL THEN RETURN w.win_post_id=_item; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.social_items s WHERE s.id=_item AND s.user_id=me AND s.kind='post' AND s.status='published') THEN RAISE EXCEPTION 'Post unavailable'; END IF;
 UPDATE public.prize_withdrawals SET win_post_id=_item WHERE id=w.id;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.wallet_link_win_post(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.wallet_link_win_post(uuid,uuid) TO authenticated;