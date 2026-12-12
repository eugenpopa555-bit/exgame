-- Owner decision 2026-12-12: game diamonds reach players only through the wallet; manual marking stays for vouchers.
CREATE OR REPLACE FUNCTION public.mark_game_prize_delivered(_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ BEGIN IF NOT public.has_role(auth.uid(),'superadmin') THEN RAISE EXCEPTION 'Forbidden'; END IF; UPDATE public.game_prizes SET status='delivered',delivered_at=now(),delivered_by=auth.uid() WHERE id=_id AND status='pending' AND NOT wallet_banked AND prize_label IS NOT NULL; IF NOT FOUND THEN RAISE EXCEPTION 'Prize banked or already delivered'; END IF; END $function$;