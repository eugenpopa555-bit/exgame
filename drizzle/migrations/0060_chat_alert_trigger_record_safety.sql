CREATE OR REPLACE FUNCTION public.enqueue_chat_alerts() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE source text; sender uuid; target uuid; dest text; nick text; ro text; ru text; row_data jsonb; BEGIN
 row_data:=to_jsonb(NEW);
 source:=CASE TG_TABLE_NAME WHEN 'direct_messages' THEN 'dm' WHEN 'messages' THEN 'clan' WHEN 'kw_messages' THEN 'kw' ELSE 'lobby' END;
 IF source='dm' THEN sender:=(row_data->>'sender_id')::uuid; dest:='/mesaje?dm='||sender; ELSE sender:=(row_data->>'user_id')::uuid; IF source='clan' THEN dest:='/mesaje?tab=clan'; ELSIF source='kw' THEN dest:='/mesaje?kw='||(row_data->>'war_id'); ELSE dest:='/kwchat/'||(row_data->>'war_id'); END IF; END IF;
 SELECT ff_nickname INTO nick FROM public.profiles WHERE id=sender AND NOT banned; IF NOT FOUND THEN RETURN NEW; END IF;
 ro:=coalesce(nick,'EX GAMING')||' ți-a trimis un mesaj.'; ru:=coalesce(nick,'EX GAMING')||' отправил(а) сообщение.';
 FOR target IN SELECT p.id FROM public.profiles p WHERE p.id<>sender AND NOT p.banned AND public.chat_alert_allowed(source,NEW.id,p.id) LOOP
 INSERT INTO public.push_deliveries(event_key,token,user_id,kind,body_ro,body_ru,destination_path,chat_source,chat_message_id) SELECT 'chat:'||source||':'||NEW.id,d.token,target,'global',ro,ru,dest,source,NEW.id FROM public.push_devices d WHERE d.user_id=target ON CONFLICT DO NOTHING;
 INSERT INTO public.telegram_deliveries(user_id,chat_id,event_key,body_ro,body_ru,destination_path,chat_source,chat_message_id) SELECT target,l.chat_id,'chat:'||source||':'||NEW.id,ro,ru,dest,source,NEW.id FROM public.telegram_links l WHERE l.user_id=target ON CONFLICT DO NOTHING;
 END LOOP; RETURN NEW; END $$;