ALTER TABLE public.telegram_deliveries ADD COLUMN IF NOT EXISTS send_started_at timestamptz;
COMMENT ON COLUMN public.telegram_deliveries.send_started_at IS 'Set just before the provider call; a lease that expires with it set had an unknown outcome and is never resent.';

CREATE OR REPLACE FUNCTION public.claim_telegram_alerts()
 RETURNS TABLE(id uuid, chat_id bigint, body_ro text, body_ru text, lang text, war_id uuid, attempts integer, lease_id uuid)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
WITH expired AS (
  -- Out of attempts, or interrupted after the provider call began: close instead of resending.
  UPDATE public.telegram_deliveries d SET status='failed'
  WHERE d.status='sending' AND d.available_at<=now() AND (d.attempts>=5 OR d.send_started_at IS NOT NULL) RETURNING d.id
), candidates AS (SELECT q.id FROM public.telegram_deliveries q WHERE q.status IN ('pending','sending') AND q.available_at<=now() AND q.attempts<5 AND q.send_started_at IS NULL ORDER BY q.created_at LIMIT 20 FOR UPDATE SKIP LOCKED), claimed AS (
UPDATE public.telegram_deliveries q SET status=CASE WHEN EXISTS(
  SELECT 1 FROM public.telegram_links l JOIN public.profiles p ON p.id=l.user_id
  WHERE l.user_id=q.user_id AND l.chat_id=q.chat_id AND NOT p.banned
    AND (q.notification_id IS NULL OR EXISTS(SELECT 1 FROM public.notifications n WHERE n.id=q.notification_id AND n.user_id=q.user_id))
    AND (q.war_id IS NULL OR EXISTS(SELECT 1 FROM public.clan_wars w WHERE w.id=q.war_id AND (public.is_active_member(w.from_clan_id,q.user_id) OR public.is_active_member(w.to_clan_id,q.user_id) OR public.can_enter_kw(w.id,q.user_id))))
    AND (q.race_result_id IS NULL OR EXISTS(SELECT 1 FROM public.race_results rr JOIN public.race_room_members rm ON rm.room_id=rr.room_id AND rm.user_id=q.user_id AND rm.status='accepted' WHERE rr.id=q.race_result_id))
) THEN 'sending' ELSE 'skipped' END,attempts=q.attempts+1,available_at=now()+interval '2 minutes',lease_id=gen_random_uuid() FROM candidates c WHERE q.id=c.id RETURNING q.*)
SELECT q.id,q.chat_id,q.body_ro,q.body_ru,p.lang,q.war_id,q.attempts,q.lease_id FROM claimed q JOIN public.profiles p ON p.id=q.user_id WHERE q.status='sending' $function$;

-- Claimed items the run had no time to start go back to the queue without losing an attempt.
CREATE OR REPLACE FUNCTION public.release_telegram_alerts(_leases uuid[]) RETURNS integer LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
  WITH released AS (
    UPDATE public.telegram_deliveries SET status='pending', attempts=GREATEST(attempts-1,0), available_at=now()
    WHERE lease_id = ANY(_leases) AND status='sending' AND send_started_at IS NULL RETURNING 1)
  SELECT count(*)::int FROM released
$$;
REVOKE EXECUTE ON FUNCTION public.release_telegram_alerts(uuid[]) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_telegram_alerts(uuid[]) TO service_role;