ALTER TABLE public.race_results ADD COLUMN finish_image_path text;
ALTER TABLE public.race_results ADD CONSTRAINT race_results_finish_image_path_check
  CHECK (finish_image_path IS NULL OR finish_image_path ~ '^[0-9a-f-]{36}/[0-9]+/[0-9a-f-]{36}\.jpg$');

CREATE OR REPLACE FUNCTION public.enqueue_telegram_race_result()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE snapshot jsonb; rid uuid; losers text; participants text; ro text; ru text; finish_photo text;
BEGIN
  IF NEW.status<>'finished' OR NEW.winner_id IS NULL OR NEW.starts_at IS NULL OR (TG_OP='UPDATE' AND OLD.status='finished') THEN RETURN NEW; END IF;
  SELECT jsonb_agg(jsonb_build_object('user_id',m.user_id,'nickname',coalesce(m.nickname,'Jucător'),'avatar',m.avatar,'finished',m.finished_at IS NOT NULL) ORDER BY m.created_at)
  INTO snapshot FROM public.race_room_members m WHERE m.room_id=NEW.id AND m.role='player' AND m.status='accepted';
  IF snapshot IS NULL THEN RETURN NEW; END IF;
  finish_photo:=NEW.id::text||'/'||floor(extract(epoch from NEW.starts_at)*1000)::bigint::text||'/'||NEW.winner_id::text||'.jpg';
  INSERT INTO public.race_results(room_id,starts_at,winner_id,winner_name,players,finish_image_path)
  VALUES(NEW.id,NEW.starts_at,NEW.winner_id,NEW.winner_name,snapshot,finish_photo)
  ON CONFLICT(room_id,starts_at) DO NOTHING RETURNING id INTO rid;
  IF rid IS NULL THEN SELECT id INTO rid FROM public.race_results WHERE room_id=NEW.id AND starts_at=NEW.starts_at; END IF;
  SELECT string_agg(coalesce(nullif(value->>'nickname',''),'Jucător'),', ' ORDER BY ordinality) INTO losers
  FROM jsonb_array_elements(snapshot) WITH ORDINALITY WHERE value->>'user_id'<>NEW.winner_id::text;
  SELECT string_agg(coalesce(nullif(value->>'nickname',''),'Jucător'),' vs ' ORDER BY ordinality) INTO participants
  FROM jsonb_array_elements(snapshot) WITH ORDINALITY;
  ro:='🏁 Rezultat EX VERSUS DEMO'||E'\n🏆 Câștigător: '||coalesce(NEW.winner_name,'Jucător')||E'\n👥 '||coalesce(participants,'—')||E'\n❌ Au pierdut: '||coalesce(losers,'—');
  ru:='🏁 Результат EX VERSUS DEMO'||E'\n🏆 Победитель: '||coalesce(NEW.winner_name,'Игрок')||E'\n👥 '||coalesce(participants,'—')||E'\n❌ Проиграли: '||coalesce(losers,'—');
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