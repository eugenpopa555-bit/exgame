ALTER TABLE public.push_deliveries ADD COLUMN chat_source text, ADD COLUMN chat_message_id uuid;
ALTER TABLE public.telegram_deliveries ADD COLUMN chat_source text, ADD COLUMN chat_message_id uuid;
CREATE FUNCTION public.chat_alert_allowed(_source text,_message uuid,_user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.profiles WHERE id=_user AND NOT banned)
 AND NOT EXISTS(SELECT 1 FROM public.app_online_sessions WHERE user_id=_user AND seen_at>now()-interval '90 seconds')
 AND CASE _source
 WHEN 'dm' THEN EXISTS(SELECT 1 FROM public.direct_messages m WHERE m.id=_message AND m.recipient_id=_user AND NOT m.deleted AND m.read_at IS NULL AND public.dm_allowed(m.sender_id,_user))
 WHEN 'clan' THEN EXISTS(SELECT 1 FROM public.messages m WHERE m.id=_message AND m.user_id<>_user AND NOT m.deleted AND public.is_active_member(m.clan_id,_user))
 WHEN 'kw' THEN EXISTS(SELECT 1 FROM public.kw_messages m JOIN public.clan_wars w ON w.id=m.war_id WHERE m.id=_message AND m.user_id<>_user AND w.status='active' AND (public.is_active_member(w.from_clan_id,_user) OR public.is_active_member(w.to_clan_id,_user)))
 WHEN 'lobby' THEN EXISTS(SELECT 1 FROM public.kw_lobby_messages m JOIN public.clan_wars w ON w.id=m.war_id WHERE m.id=_message AND m.user_id<>_user AND w.status='open' AND NOT w.lobby_closed AND (_user=w.requested_by OR public.is_clan_leader(w.from_clan_id,_user) OR EXISTS(SELECT 1 FROM public.kw_lobby_messages prev WHERE prev.war_id=w.id AND prev.user_id=_user)))
 ELSE false END
$$;
REVOKE ALL ON FUNCTION public.chat_alert_allowed(text,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.chat_alert_allowed(text,uuid,uuid) TO service_role;
CREATE FUNCTION public.guard_chat_delivery() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NEW.chat_source IS NOT NULL AND NEW.status IN ('pending','sending') AND NOT public.chat_alert_allowed(NEW.chat_source,NEW.chat_message_id,NEW.user_id) THEN NEW.status:='skipped'; END IF;
 RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.guard_chat_delivery() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER chat_push_guard BEFORE INSERT OR UPDATE ON public.push_deliveries FOR EACH ROW EXECUTE FUNCTION public.guard_chat_delivery();
CREATE TRIGGER chat_telegram_guard BEFORE INSERT OR UPDATE ON public.telegram_deliveries FOR EACH ROW EXECUTE FUNCTION public.guard_chat_delivery();
CREATE FUNCTION public.enqueue_chat_alerts() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE source text; sender uuid; target uuid; dest text; nick text; ro text; ru text; BEGIN
 source:=CASE TG_TABLE_NAME WHEN 'direct_messages' THEN 'dm' WHEN 'messages' THEN 'clan' WHEN 'kw_messages' THEN 'kw' ELSE 'lobby' END;
 IF source='dm' THEN sender:=NEW.sender_id; dest:='/mesaje?dm='||sender; ELSE sender:=NEW.user_id; dest:=CASE source WHEN 'clan' THEN '/mesaje?tab=clan' WHEN 'kw' THEN '/mesaje?kw='||NEW.war_id ELSE '/kwchat/'||NEW.war_id END; END IF;
 SELECT ff_nickname INTO nick FROM public.profiles WHERE id=sender AND NOT banned; IF NOT FOUND THEN RETURN NEW; END IF;
 ro:=coalesce(nick,'EX GAMING')||' ți-a trimis un mesaj.'; ru:=coalesce(nick,'EX GAMING')||' отправил(а) сообщение.';
 FOR target IN SELECT p.id FROM public.profiles p WHERE p.id<>sender AND NOT p.banned AND public.chat_alert_allowed(source,NEW.id,p.id) LOOP
 INSERT INTO public.push_deliveries(event_key,token,user_id,kind,body_ro,body_ru,destination_path,chat_source,chat_message_id) SELECT 'chat:'||source||':'||NEW.id,d.token,target,'global',ro,ru,dest,source,NEW.id FROM public.push_devices d WHERE d.user_id=target ON CONFLICT DO NOTHING;
 INSERT INTO public.telegram_deliveries(user_id,chat_id,event_key,body_ro,body_ru,destination_path,chat_source,chat_message_id) SELECT target,l.chat_id,'chat:'||source||':'||NEW.id,ro,ru,dest,source,NEW.id FROM public.telegram_links l WHERE l.user_id=target ON CONFLICT DO NOTHING;
 END LOOP; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.enqueue_chat_alerts() FROM PUBLIC,anon,authenticated;
DROP TRIGGER messages_phone_push ON public.messages;
DROP TRIGGER kw_messages_phone_push ON public.kw_messages;
CREATE TRIGGER messages_chat_alert AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.enqueue_chat_alerts();
CREATE TRIGGER kw_chat_alert AFTER INSERT ON public.kw_messages FOR EACH ROW EXECUTE FUNCTION public.enqueue_chat_alerts();
CREATE TRIGGER dm_chat_alert AFTER INSERT ON public.direct_messages FOR EACH ROW EXECUTE FUNCTION public.enqueue_chat_alerts();
CREATE TRIGGER lobby_chat_alert AFTER INSERT ON public.kw_lobby_messages FOR EACH ROW EXECUTE FUNCTION public.enqueue_chat_alerts();