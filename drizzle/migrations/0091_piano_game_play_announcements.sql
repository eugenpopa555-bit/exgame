CREATE OR REPLACE FUNCTION public.record_game_play(_game text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid:=auth.uid(); nick text; title text; img text; ro text; ru text; ev uuid:=gen_random_uuid(); ids uuid[]; total bigint; destination text;
BEGIN
 IF me IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 IF _game NOT IN ('lucky-wheel','diamond-racing','piano-tiles') THEN RAISE EXCEPTION 'Invalid game'; END IF;
 SELECT ff_nickname INTO nick FROM public.profiles WHERE id=me AND NOT banned;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.game_plays(user_id,game_id) VALUES(me,_game) ON CONFLICT DO NOTHING;
 IF NOT public.game_has_real_prizes(_game) THEN RETURN false; END IF;
 UPDATE public.game_plays SET last_broadcast_at=now() WHERE user_id=me AND game_id=_game AND (last_broadcast_at IS NULL OR last_broadcast_at<now()-interval '24 hours');
 IF NOT FOUND THEN RETURN false; END IF;
 title:=CASE _game WHEN 'lucky-wheel' THEN 'ROATA NOROCULUI' WHEN 'piano-tiles' THEN 'EX PIANO TILES' ELSE 'EX DIAMOND RACING' END;
 img:=CASE _game WHEN 'lucky-wheel' THEN 'games/lucky-wheel.png' WHEN 'piano-tiles' THEN 'games/piano-tiles.png' ELSE 'games/diamond-racing.jpg' END;
 destination:=CASE _game WHEN 'lucky-wheel' THEN '/gaming/roata-norocului' WHEN 'piano-tiles' THEN '/gaming/piano-tiles' ELSE '/gaming/diamond-racing' END;
 SELECT count(*) INTO total FROM public.game_plays WHERE game_id=_game;
 ro:='🎮 '||coalesce(nick,'Un jucător')||' joacă acum '||title||' în EX GAMING!';
 ru:='🎮 '||coalesce(nick,'Игрок')||' сейчас играет в '||CASE _game WHEN 'lucky-wheel' THEN 'КОЛЕСО УДАЧИ' ELSE title END||' в EX GAMING!';
 IF _game='piano-tiles' THEN
   ro:=ro||E'\n🎹 '||total||' jucători au încercat jocul. 👑 3 coroane · Voucher săptămânal.';
   ru:=ru||E'\n🎹 '||total||' игроков попробовали игру. 👑 3 короны · Недельный ваучер.';
 END IF;
 WITH ins AS (INSERT INTO public.notifications(user_id,type,actor_id,actor_name,body_ro,body_ru,image_path)
   SELECT id,'game_playing',me,nick,ro,ru,img FROM public.profiles WHERE NOT banned AND id<>me RETURNING id)
 SELECT array_agg(id) INTO ids FROM ins;
 INSERT INTO public.push_deliveries(event_key,token,user_id,kind,body_ro,body_ru,image_path,destination_path)
   SELECT 'game:'||ev,d.token,d.user_id,'global',ro,ru,img,destination FROM public.push_devices d JOIN public.profiles p ON p.id=d.user_id WHERE NOT p.banned AND d.user_id<>me ON CONFLICT DO NOTHING;
 UPDATE public.telegram_deliveries SET image_path=img,destination_path=destination WHERE notification_id=ANY(ids);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.record_game_play(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_game_play(text) TO authenticated;