ALTER TABLE public.push_deliveries ADD COLUMN public_image_url text, ADD COLUMN destination_path text;
ALTER TABLE public.telegram_deliveries ADD COLUMN public_image_url text, ADD COLUMN destination_path text;
CREATE TABLE public.gaming_reminder_events(user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,event_key text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(user_id,event_key));
GRANT ALL ON public.gaming_reminder_events TO service_role;
ALTER TABLE public.gaming_reminder_events ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.enqueue_scheduled_gaming_alerts() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE local_now timestamp := now() AT TIME ZONE 'Europe/Chisinau'; h integer; candidate record; ro text; ru text; img text; dest text; notice uuid; inserted_count integer:=0;
BEGIN
 h:=extract(hour FROM local_now)::integer;
 IF h<8 OR h>=22 THEN RETURN 0; END IF;
 FOR candidate IN
 WITH eligible AS (
 SELECT p.id AS user_id,'wheel:'||s.spun_at::text AS event_key,'wheel' AS kind
 FROM public.profiles p JOIN public.lucky_wheel_spins s ON s.user_id=p.id
 WHERE NOT p.banned AND s.spun_at+interval '24 hours'<=now() AND s.spun_at>=now()-interval '48 hours'
 AND public.game_is_open('lucky-wheel') AND NOT public.game_is_unlimited('lucky-wheel')
 UNION ALL
 SELECT p.id,'daily:'||local_now::date::text||':'||h::text,CASE h WHEN 9 THEN 'morning' WHEN 14 THEN 'day' ELSE 'evening' END
 FROM public.profiles p WHERE NOT p.banned AND h IN (9,14,21)
 ) SELECT e.* FROM eligible e WHERE NOT EXISTS(SELECT 1 FROM public.gaming_reminder_events r WHERE r.user_id=e.user_id AND r.event_key=e.event_key) ORDER BY e.user_id,e.event_key LIMIT 200
 LOOP
 INSERT INTO public.gaming_reminder_events(user_id,event_key) VALUES(candidate.user_id,candidate.event_key) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN CONTINUE; END IF;
 dest:='/gaming'; img:='https://exgame.app/gaming-notifications/'||CASE WHEN candidate.kind='wheel' THEN 'day' ELSE candidate.kind END||'.jpg';
 CASE candidate.kind
 WHEN 'wheel' THEN ro:='❄️ Roata ta este disponibilă din nou! Intră în EX GAMING și încearcă o nouă rotire.';ru:='❄️ Твоё колесо снова доступно! Заходи в EX GAMING и попробуй новый спин.';dest:='/gaming/roata-norocului';
 WHEN 'morning' THEN ro:='☀️ Bună dimineața! EX GAMING îți dorește o zi frumoasă. Intră să vezi jocurile și noutățile comunității.';ru:='☀️ Доброе утро! EX GAMING желает тебе прекрасного дня. Загляни в игры и новости сообщества.';
 WHEN 'day' THEN ro:='🎮 O pauză pentru EX GAMING? Descoperă jocurile și invită-ți prietenii la o cursă. Verifică în aplicație când poți juca.';ru:='🎮 Перерыв с EX GAMING? Загляни в игры и пригласи друзей на гонку. Доступность игры смотри в приложении.';
 ELSE ro:='🌙 Seară plăcută din partea EX GAMING! Mulțumim că faci parte din comunitate. Ne vedem la următoarea aventură!';ru:='🌙 Приятного вечера от EX GAMING! Спасибо, что ты с нами. До встречи в следующем приключении!';
 END CASE;
 -- Global inbox entries retain existing text rendering; this service-only event, not a client, owns fan-out.
 INSERT INTO public.notifications(user_id,type,actor_name,body_ro,body_ru) VALUES(candidate.user_id,'global_announcement','EX GAMING',ro,ru) RETURNING id INTO notice;
 UPDATE public.telegram_deliveries SET public_image_url=img,destination_path=dest WHERE notification_id=notice;
 INSERT INTO public.push_deliveries(event_key,token,user_id,kind,body_ro,body_ru,public_image_url,destination_path)
 SELECT 'gaming:'||candidate.event_key,d.token,d.user_id,'global',ro,ru,img,dest FROM public.push_devices d WHERE d.user_id=candidate.user_id ON CONFLICT DO NOTHING;
 inserted_count:=inserted_count+1;
 END LOOP;
 RETURN inserted_count;
END $$;
REVOKE ALL ON FUNCTION public.enqueue_scheduled_gaming_alerts() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_scheduled_gaming_alerts() TO service_role;