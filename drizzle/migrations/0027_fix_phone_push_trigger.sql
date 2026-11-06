CREATE OR REPLACE FUNCTION public.enqueue_phone_push()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
 IF TG_TABLE_NAME='notifications' THEN
  IF NEW.type LIKE 'kw%' THEN
   INSERT INTO public.push_deliveries(event_key,token,user_id,kind,clan_id,war_id)
   SELECT 'notification:'||NEW.id,d.token,d.user_id,'kw',NEW.clan_id,NEW.war_id FROM public.push_devices d JOIN public.profiles p ON p.id=d.user_id WHERE d.user_id=NEW.user_id AND NOT p.banned ON CONFLICT DO NOTHING;
  END IF;
 ELSIF TG_TABLE_NAME='messages' THEN
  INSERT INTO public.push_deliveries(event_key,token,user_id,kind,clan_id,message_id)
  SELECT 'message:'||NEW.id,d.token,d.user_id,'clan_message',NEW.clan_id,NEW.id FROM public.push_devices d WHERE d.user_id<>NEW.user_id AND public.is_active_member(NEW.clan_id,d.user_id) ON CONFLICT DO NOTHING;
 ELSIF TG_TABLE_NAME='kw_messages' THEN
  INSERT INTO public.push_deliveries(event_key,token,user_id,kind,war_id,message_id)
  SELECT 'kwmessage:'||NEW.id,d.token,d.user_id,'kw_message',NEW.war_id,NEW.id FROM public.push_devices d JOIN public.profiles p ON p.id=d.user_id WHERE d.user_id<>NEW.user_id AND NOT p.banned AND public.can_enter_kw(NEW.war_id,d.user_id) ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $function$;