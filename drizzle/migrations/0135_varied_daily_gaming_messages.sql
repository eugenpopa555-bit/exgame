CREATE OR REPLACE FUNCTION public.enqueue_scheduled_gaming_alerts()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE local_now timestamp := now() AT TIME ZONE 'Europe/Chisinau'; h integer; v integer; candidate record; ro text; ru text; img text; dest text; notice uuid; inserted_count integer:=0;
BEGIN
 h:=extract(hour FROM local_now)::integer;
 IF h<8 OR h>=22 THEN RETURN 0; END IF;
 -- The daily text rotates by calendar day so players do not read the same line every day.
 v:=extract(doy FROM local_now)::integer % 3;
 FOR candidate IN
 WITH eligible AS (
 SELECT p.id AS user_id,'wheel:'||s.spun_at::text AS event_key,'wheel' AS kind
 FROM public.profiles p JOIN public.lucky_wheel_spins s ON s.user_id=p.id
 WHERE NOT p.banned AND s.spun_at+interval '24 hours'<=now() AND s.spun_at>=now()-interval '48 hours'
 AND public.game_is_open('lucky-wheel') AND NOT public.game_is_unlimited('lucky-wheel')
 UNION ALL
 SELECT p.id,'daily:'||local_now::date::text||':'||h::text,CASE h WHEN 9 THEN 'morning' WHEN 14 THEN 'day' ELSE 'evening' END
 FROM public.profiles p WHERE NOT p.banned AND h IN (9,14,21) AND EXISTS (SELECT 1 FROM public.game_schedules WHERE visible)
 ) SELECT e.* FROM eligible e WHERE NOT EXISTS(SELECT 1 FROM public.gaming_reminder_events r WHERE r.user_id=e.user_id AND r.event_key=e.event_key) ORDER BY e.user_id,e.event_key LIMIT 200
 LOOP
 INSERT INTO public.gaming_reminder_events(user_id,event_key) VALUES(candidate.user_id,candidate.event_key) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN CONTINUE; END IF;
 dest:='/gaming'; img:='https://exgame.app/gaming-notifications/'||CASE WHEN candidate.kind='wheel' THEN 'day' ELSE candidate.kind END||'.jpg';
 CASE candidate.kind
 WHEN 'wheel' THEN ro:='❄️ Roata ta este disponibilă din nou! Intră în EX GAMING și încearcă o nouă rotire.';ru:='❄️ Твоё колесо снова доступно! Заходи в EX GAMING и попробуй новый спин.';dest:='/gaming/roata-norocului';
 WHEN 'morning' THEN
  CASE v
  WHEN 0 THEN ro:='☀️ Bună dimineața! Începe ziua cu o partidă în EX GAMING — jocurile te așteaptă.';ru:='☀️ Доброе утро! Начни день с партии в EX GAMING — игры уже ждут.';
  WHEN 1 THEN ro:='☀️ Neața! Vezi ce au postat prietenii tăi și ce e nou în comunitate.';ru:='☀️ Доброе утро! Посмотри, что выложили друзья и что нового в сообществе.';dest:='/stiri';
  ELSE ro:='☀️ O zi bună! Verifică pe ce loc este clanul tău în Turneu.';ru:='☀️ Хорошего дня! Проверь, на каком месте твой клан в Турнире.';dest:='/turneu';
  END CASE;
 WHEN 'day' THEN
  CASE v
  WHEN 0 THEN ro:='🎮 Pauză de joc? Cheamă un prieten la o partidă în EX GAMING.';ru:='🎮 Перерыв на игру? Позови друга на партию в EX GAMING.';
  WHEN 1 THEN ro:='⚔️ Clanul tău e gata de KW? Caută un adversar sau lasă o cerere.';ru:='⚔️ Твой клан готов к КВ? Найди соперника или оставь заявку.';dest:='/';
  ELSE ro:='🤖 Ai o întrebare? EX AI îți răspunde pe loc — încearcă-l.';ru:='🤖 Есть вопрос? EX AI ответит сразу — попробуй.';dest:='/ai';
  END CASE;
 ELSE
  CASE v
  WHEN 0 THEN ro:='🌙 Seară bună! Mai ai timp de o partidă înainte de somn?';ru:='🌙 Добрый вечер! Успеешь сыграть партию перед сном?';
  WHEN 1 THEN ro:='🌙 Ziua se încheie — vezi ce au postat prietenii tăi azi.';ru:='🌙 День заканчивается — посмотри, что сегодня выложили друзья.';dest:='/stiri';
  ELSE ro:='🌙 Mulțumim că ești cu noi! Ne vedem mâine în EX GAMING.';ru:='🌙 Спасибо, что ты с нами! До завтра в EX GAMING.';
  END CASE;
 END CASE;
 -- Global inbox entries retain existing text rendering; this service-only event, not a client, owns fan-out.
 INSERT INTO public.notifications(user_id,type,actor_name,body_ro,body_ru) VALUES(candidate.user_id,'global_announcement','EX GAMING',ro,ru) RETURNING id INTO notice;
 UPDATE public.telegram_deliveries SET public_image_url=img,destination_path=dest WHERE notification_id=notice;
 INSERT INTO public.push_deliveries(event_key,token,user_id,kind,body_ro,body_ru,public_image_url,destination_path)
 SELECT 'gaming:'||candidate.event_key,d.token,d.user_id,'global',ro,ru,img,dest FROM public.push_devices d WHERE d.user_id=candidate.user_id ON CONFLICT DO NOTHING;
 inserted_count:=inserted_count+1;
 END LOOP;
 RETURN inserted_count;
END $function$;