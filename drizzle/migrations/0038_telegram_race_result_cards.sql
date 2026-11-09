CREATE TABLE public.race_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.race_rooms(id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL,
  winner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  winner_name text,
  players jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(room_id, starts_at)
);
GRANT ALL ON public.race_results TO service_role;
REVOKE ALL ON public.race_results FROM anon, authenticated;
ALTER TABLE public.race_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telegram_deliveries ADD COLUMN race_result_id uuid REFERENCES public.race_results(id) ON DELETE CASCADE;

CREATE OR REPLACE FUNCTION public.enqueue_telegram_race_result()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE snapshot jsonb; rid uuid; losers text; ro text; ru text;
BEGIN
  IF NEW.status<>'finished' OR NEW.winner_id IS NULL OR NEW.starts_at IS NULL OR (TG_OP='UPDATE' AND OLD.status='finished') THEN RETURN NEW; END IF;
  SELECT jsonb_agg(jsonb_build_object('user_id',m.user_id,'nickname',coalesce(m.nickname,'Jucător'),'avatar',m.avatar,'finished',m.finished_at IS NOT NULL) ORDER BY m.created_at)
  INTO snapshot FROM public.race_room_members m WHERE m.room_id=NEW.id AND m.role='player' AND m.status='accepted';
  IF snapshot IS NULL THEN RETURN NEW; END IF;
  INSERT INTO public.race_results(room_id,starts_at,winner_id,winner_name,players)
  VALUES(NEW.id,NEW.starts_at,NEW.winner_id,NEW.winner_name,snapshot)
  ON CONFLICT(room_id,starts_at) DO NOTHING RETURNING id INTO rid;
  IF rid IS NULL THEN SELECT id INTO rid FROM public.race_results WHERE room_id=NEW.id AND starts_at=NEW.starts_at; END IF;
  SELECT string_agg(coalesce(nullif(value->>'nickname',''),'Jucător'),', ' ORDER BY ordinality) INTO losers
  FROM jsonb_array_elements(snapshot) WITH ORDINALITY WHERE value->>'user_id'<>NEW.winner_id::text;
  ro:='🏁 Rezultat EX VERSUS DEMO'||E'\n🏆 Câștigător: '||coalesce(NEW.winner_name,'Jucător')||E'\n❌ Au pierdut: '||coalesce(losers,'—');
  ru:='🏁 Результат EX VERSUS DEMO'||E'\n🏆 Победитель: '||coalesce(NEW.winner_name,'Игрок')||E'\n❌ Проиграли: '||coalesce(losers,'—');
  INSERT INTO public.telegram_deliveries(user_id,chat_id,event_key,race_result_id,body_ro,body_ru,image_path)
  SELECT l.user_id,l.chat_id,'race-result:'||rid::text,rid,ro,ru,'https://exgame.app/api/public/race-result-image/'||rid::text
  FROM public.race_room_members m
  JOIN public.telegram_links l ON l.user_id=m.user_id
  JOIN public.profiles p ON p.id=m.user_id AND NOT p.banned
  WHERE m.room_id=NEW.id AND m.status='accepted'
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.enqueue_telegram_race_result() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER telegram_race_result_queue AFTER INSERT OR UPDATE OF status ON public.race_rooms
FOR EACH ROW EXECUTE FUNCTION public.enqueue_telegram_race_result();

CREATE OR REPLACE FUNCTION public.claim_telegram_alerts() RETURNS TABLE(id uuid,chat_id bigint,body_ro text,body_ru text,lang text,war_id uuid,attempts integer,lease_id uuid) LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
WITH candidates AS (SELECT q.id FROM public.telegram_deliveries q WHERE q.status IN ('pending','sending') AND q.available_at<=now() AND q.attempts<5 ORDER BY q.created_at LIMIT 20 FOR UPDATE SKIP LOCKED), claimed AS (
UPDATE public.telegram_deliveries q SET status=CASE WHEN EXISTS(
  SELECT 1 FROM public.telegram_links l JOIN public.profiles p ON p.id=l.user_id
  WHERE l.user_id=q.user_id AND l.chat_id=q.chat_id AND NOT p.banned
    AND (q.notification_id IS NULL OR EXISTS(SELECT 1 FROM public.notifications n WHERE n.id=q.notification_id AND n.user_id=q.user_id))
    AND (q.war_id IS NULL OR EXISTS(SELECT 1 FROM public.clan_wars w WHERE w.id=q.war_id AND (public.is_active_member(w.from_clan_id,q.user_id) OR public.is_active_member(w.to_clan_id,q.user_id) OR public.can_enter_kw(w.id,q.user_id))))
    AND (q.race_result_id IS NULL OR EXISTS(SELECT 1 FROM public.race_results rr JOIN public.race_room_members rm ON rm.room_id=rr.room_id AND rm.user_id=q.user_id AND rm.status='accepted' WHERE rr.id=q.race_result_id))
) THEN 'sending' ELSE 'skipped' END,attempts=q.attempts+1,available_at=now()+interval '2 minutes',lease_id=gen_random_uuid() FROM candidates c WHERE q.id=c.id RETURNING q.*)
SELECT q.id,q.chat_id,q.body_ro,q.body_ru,p.lang,q.war_id,q.attempts,q.lease_id FROM claimed q JOIN public.profiles p ON p.id=q.user_id WHERE q.status='sending' $$;
REVOKE ALL ON FUNCTION public.claim_telegram_alerts() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_telegram_alerts() TO service_role;