CREATE TABLE public.game_plays(
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 game_id text NOT NULL CHECK (game_id IN ('lucky-wheel','diamond-racing')),
 first_played_at timestamptz NOT NULL DEFAULT now(),
 last_broadcast_at timestamptz,
 PRIMARY KEY(user_id,game_id));
GRANT ALL ON public.game_plays TO service_role;
ALTER TABLE public.game_plays ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.game_play_counts() RETURNS TABLE(game_id text, players bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT game_id,count(*) FROM public.game_plays GROUP BY game_id $$;
GRANT EXECUTE ON FUNCTION public.game_play_counts() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.record_game_play(_game text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); nick text; title text; img text; ro text; ru text; ev uuid:=gen_random_uuid(); ids uuid[];
BEGIN
 IF me IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 IF _game NOT IN ('lucky-wheel','diamond-racing') THEN RAISE EXCEPTION 'Invalid game'; END IF;
 SELECT ff_nickname INTO nick FROM public.profiles WHERE id=me AND NOT banned;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.game_plays(user_id,game_id) VALUES(me,_game) ON CONFLICT DO NOTHING;
 UPDATE public.game_plays SET last_broadcast_at=now() WHERE user_id=me AND game_id=_game AND (last_broadcast_at IS NULL OR last_broadcast_at<now()-interval '24 hours');
 IF NOT FOUND THEN RETURN false; END IF;
 title:=CASE _game WHEN 'lucky-wheel' THEN 'ROATA NOROCULUI' ELSE 'EX DIAMOND RACING' END;
 img:=CASE _game WHEN 'lucky-wheel' THEN 'games/lucky-wheel.png' ELSE 'games/diamond-racing.jpg' END;
 ro:='🎮 '||coalesce(nick,'Un jucător')||' joacă acum '||title||' în EX GAMING!';
 ru:='🎮 '||coalesce(nick,'Игрок')||' сейчас играет в '||CASE _game WHEN 'lucky-wheel' THEN 'КОЛЕСО УДАЧИ' ELSE title END||' в EX GAMING!';
 WITH ins AS (INSERT INTO public.notifications(user_id,type,actor_id,actor_name,body_ro,body_ru,image_path)
   SELECT id,'game_playing',me,nick,ro,ru,img FROM public.profiles WHERE NOT banned AND id<>me RETURNING id)
 SELECT array_agg(id) INTO ids FROM ins;
 INSERT INTO public.push_deliveries(event_key,token,user_id,kind,body_ro,body_ru,image_path)
   SELECT 'game:'||ev,d.token,d.user_id,'global',ro,ru,img FROM public.push_devices d JOIN public.profiles p ON p.id=d.user_id WHERE NOT p.banned AND d.user_id<>me ON CONFLICT DO NOTHING;
 UPDATE public.telegram_deliveries SET image_path=img WHERE notification_id=ANY(ids);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.record_game_play(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_game_play(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.enqueue_telegram_notification() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE ro text; ru text; BEGIN
IF NEW.type NOT IN ('global_announcement','game_playing') AND NEW.type NOT LIKE 'kw%' THEN RETURN NEW; END IF;
ro:=CASE WHEN NEW.type IN ('global_announcement','game_playing') THEN coalesce(nullif(NEW.body_ro,''),NEW.body_ru) ELSE 'KW: '||coalesce(NEW.clan_name,'EX GAMING')||' — '||CASE NEW.type WHEN 'kw_challenge' THEN 'cerere de meci' WHEN 'kw_member_request' THEN 'un membru a propus un meci' WHEN 'kw_room_invite' THEN 'invitație în cameră' WHEN 'kw_accepted' THEN 'meci acceptat' WHEN 'kw_rejected' THEN 'meci respins' WHEN 'kw_req_approved' THEN 'cerere aprobată' WHEN 'kw_req_denied' THEN 'cerere respinsă' ELSE 'actualizare meci' END END;
ru:=CASE WHEN NEW.type IN ('global_announcement','game_playing') THEN coalesce(nullif(NEW.body_ru,''),NEW.body_ro) ELSE 'KW: '||coalesce(NEW.clan_name,'EX GAMING')||' — '||CASE NEW.type WHEN 'kw_challenge' THEN 'вызов на матч' WHEN 'kw_member_request' THEN 'участник предложил матч' WHEN 'kw_room_invite' THEN 'приглашение в комнату' WHEN 'kw_accepted' THEN 'матч принят' WHEN 'kw_rejected' THEN 'матч отклонён' WHEN 'kw_req_approved' THEN 'заявка одобрена' WHEN 'kw_req_denied' THEN 'заявка отклонена' ELSE 'обновление матча' END END;
INSERT INTO public.telegram_deliveries(user_id,chat_id,event_key,notification_id,war_id,body_ro,body_ru) SELECT l.user_id,l.chat_id,'notification:'||NEW.id,NEW.id,NEW.war_id,coalesce(ro,'EX GAMING'),coalesce(ru,'EX GAMING') FROM public.telegram_links l JOIN public.profiles p ON p.id=l.user_id WHERE l.user_id=NEW.user_id AND NOT p.banned ON CONFLICT DO NOTHING; RETURN NEW; END $$;