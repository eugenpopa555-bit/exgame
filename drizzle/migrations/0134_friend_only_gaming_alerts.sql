CREATE OR REPLACE FUNCTION public.record_game_play(_game text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE me uuid:=auth.uid(); nick text; img text; ro text; ru text; ev uuid:=gen_random_uuid(); ids uuid[];
BEGIN
 IF me IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 IF _game NOT IN ('lucky-wheel','diamond-racing','piano-tiles') THEN RAISE EXCEPTION 'Invalid game'; END IF;
 SELECT ff_nickname INTO nick FROM public.profiles WHERE id=me AND NOT banned;
 IF NOT FOUND THEN RETURN false; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.game_schedules WHERE game=_game AND visible) THEN RETURN false; END IF;
 INSERT INTO public.game_plays(user_id,game_id) VALUES(me,_game) ON CONFLICT DO NOTHING;
 IF NOT public.game_has_real_prizes(_game) THEN RETURN false; END IF;
 -- One "entered Gaming" alert per player per 24h across every game, serialized per caller.
 PERFORM pg_advisory_xact_lock(hashtext('game-play:'||me::text));
 IF EXISTS (SELECT 1 FROM public.game_plays WHERE user_id=me AND last_broadcast_at>=now()-interval '24 hours') THEN RETURN false; END IF;
 UPDATE public.game_plays SET last_broadcast_at=now() WHERE user_id=me AND game_id=_game;
 img:=CASE _game WHEN 'lucky-wheel' THEN 'games/lucky-wheel.png' WHEN 'piano-tiles' THEN 'games/piano-tiles.png' ELSE 'games/diamond-racing.jpg' END;
 ro:='🎮 Prietenul tău '||coalesce(nick,'')||' a intrat în Gaming.';
 ru:='🎮 Твой друг '||coalesce(nick,'')||' зашёл в Gaming.';
 -- Accepted friends only, never players who blocked each other.
 CREATE TEMP TABLE IF NOT EXISTS game_play_friends(id uuid PRIMARY KEY) ON COMMIT DROP;
 TRUNCATE game_play_friends;
 INSERT INTO game_play_friends
   SELECT DISTINCT p.id FROM public.friendships f
   JOIN public.profiles p ON p.id=CASE WHEN f.requester_id=me THEN f.addressee_id ELSE f.requester_id END
   WHERE f.status='accepted' AND (f.requester_id=me OR f.addressee_id=me) AND NOT p.banned AND p.id<>me
   AND NOT EXISTS (SELECT 1 FROM public.social_blocks b WHERE (b.user_id=p.id AND b.blocked_id=me) OR (b.user_id=me AND b.blocked_id=p.id));
 WITH ins AS (INSERT INTO public.notifications(user_id,type,actor_id,actor_name,body_ro,body_ru,image_path)
   SELECT id,'game_playing',me,nick,ro,ru,img FROM game_play_friends RETURNING id)
 SELECT array_agg(id) INTO ids FROM ins;
 IF ids IS NULL THEN RETURN false; END IF;
 INSERT INTO public.push_deliveries(event_key,token,user_id,kind,body_ro,body_ru,image_path,destination_path)
   SELECT 'game:'||ev,d.token,d.user_id,'global',ro,ru,img,'/gaming' FROM public.push_devices d JOIN game_play_friends g ON g.id=d.user_id ON CONFLICT DO NOTHING;
 UPDATE public.telegram_deliveries SET image_path=img,destination_path='/gaming' WHERE notification_id=ANY(ids);
 RETURN true;
END $function$;