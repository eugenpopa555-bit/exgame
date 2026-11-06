CREATE TABLE public.push_devices (
 token text PRIMARY KEY CHECK (length(token) BETWEEN 20 AND 4096),
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.push_devices TO service_role;
ALTER TABLE public.push_devices ENABLE ROW LEVEL SECURITY;
CREATE INDEX push_devices_user_idx ON public.push_devices(user_id);
CREATE TABLE public.push_deliveries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 event_key text NOT NULL,
 token text NOT NULL REFERENCES public.push_devices(token) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK (kind IN ('kw','clan_message','kw_message','global')),
 clan_id uuid, war_id uuid, message_id uuid,
 body_ro text, body_ru text,
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sending','sent','failed','skipped')),
 attempts int NOT NULL DEFAULT 0,
 available_at timestamptz NOT NULL DEFAULT now(),
 lease_id uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(event_key, token)
);
GRANT ALL ON public.push_deliveries TO service_role;
ALTER TABLE public.push_deliveries ENABLE ROW LEVEL SECURITY;
CREATE INDEX push_deliveries_pending_idx ON public.push_deliveries(status,available_at);
CREATE OR REPLACE FUNCTION public.register_push_device(_token text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND NOT banned) THEN RAISE EXCEPTION 'forbidden'; END IF;
 INSERT INTO public.push_devices(token,user_id) VALUES (_token,auth.uid()) ON CONFLICT(token) DO UPDATE SET updated_at=now() WHERE push_devices.user_id=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'device_already_registered'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.register_push_device(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.register_push_device(text) TO authenticated;
CREATE OR REPLACE FUNCTION public.unregister_push_device(_token text) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
 DELETE FROM public.push_devices WHERE token=_token AND user_id=auth.uid()
$$;
REVOKE ALL ON FUNCTION public.unregister_push_device(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.unregister_push_device(text) TO authenticated;
CREATE OR REPLACE FUNCTION public.enqueue_phone_push() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF TG_TABLE_NAME='notifications' AND NEW.type LIKE 'kw%' THEN
  INSERT INTO public.push_deliveries(event_key,token,user_id,kind,clan_id,war_id)
  SELECT 'notification:'||NEW.id,d.token,d.user_id,'kw',NEW.clan_id,NEW.war_id FROM public.push_devices d JOIN public.profiles p ON p.id=d.user_id WHERE d.user_id=NEW.user_id AND NOT p.banned ON CONFLICT DO NOTHING;
 ELSIF TG_TABLE_NAME='messages' THEN
  INSERT INTO public.push_deliveries(event_key,token,user_id,kind,clan_id,message_id)
  SELECT 'message:'||NEW.id,d.token,d.user_id,'clan_message',NEW.clan_id,NEW.id FROM public.push_devices d WHERE d.user_id<>NEW.user_id AND public.is_active_member(NEW.clan_id,d.user_id) ON CONFLICT DO NOTHING;
 ELSIF TG_TABLE_NAME='kw_messages' THEN
  INSERT INTO public.push_deliveries(event_key,token,user_id,kind,war_id,message_id)
  SELECT 'kwmessage:'||NEW.id,d.token,d.user_id,'kw_message',NEW.war_id,NEW.id FROM public.push_devices d JOIN public.profiles p ON p.id=d.user_id WHERE d.user_id<>NEW.user_id AND NOT p.banned AND public.can_enter_kw(NEW.war_id,d.user_id) ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.enqueue_phone_push() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER notifications_phone_push AFTER INSERT ON public.notifications FOR EACH ROW EXECUTE FUNCTION public.enqueue_phone_push();
CREATE TRIGGER messages_phone_push AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.enqueue_phone_push();
CREATE TRIGGER kw_messages_phone_push AFTER INSERT ON public.kw_messages FOR EACH ROW EXECUTE FUNCTION public.enqueue_phone_push();
CREATE OR REPLACE FUNCTION public.queue_global_phone_push(_ro text,_ru text,_event uuid) RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n int;
BEGIN
 INSERT INTO public.push_deliveries(event_key,token,user_id,kind,body_ro,body_ru)
 SELECT 'global:'||_event,d.token,d.user_id,'global',_ro,_ru FROM public.push_devices d JOIN public.profiles p ON p.id=d.user_id WHERE NOT p.banned ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT; RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.queue_global_phone_push(text,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.queue_global_phone_push(text,text,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.claim_phone_push(_limit int) RETURNS TABLE(id uuid,token text,kind text,war_id uuid,body_ro text,body_ru text,lang text,attempts int,lease_id uuid) LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
 WITH candidates AS (
 SELECT q.id FROM public.push_deliveries q WHERE q.status IN ('pending','sending') AND q.available_at<=now() AND q.attempts<5 ORDER BY q.created_at LIMIT least(greatest(_limit,1),50) FOR UPDATE SKIP LOCKED
 ), claimed AS (
 UPDATE public.push_deliveries q SET status=CASE WHEN EXISTS(
 SELECT 1 FROM public.profiles p JOIN public.push_devices d ON d.user_id=p.id AND d.token=q.token WHERE p.id=q.user_id AND NOT p.banned AND (
 q.kind='global' OR (q.kind='kw' AND EXISTS(SELECT 1 FROM public.notifications n WHERE 'notification:'||n.id=q.event_key AND n.user_id=q.user_id AND NOT n.read))
 OR (q.kind='clan_message' AND public.is_active_member(q.clan_id,q.user_id) AND EXISTS(SELECT 1 FROM public.messages m WHERE m.id=q.message_id AND NOT m.deleted))
 OR (q.kind='kw_message' AND public.can_enter_kw(q.war_id,q.user_id) AND EXISTS(SELECT 1 FROM public.kw_messages m JOIN public.clan_wars w ON w.id=m.war_id WHERE m.id=q.message_id AND w.status='active'))
 )) THEN 'sending' ELSE 'skipped' END, attempts=q.attempts+1,available_at=now()+interval '2 minutes',lease_id=gen_random_uuid()
 FROM candidates c WHERE q.id=c.id RETURNING q.*
 ) SELECT q.id,q.token,q.kind,q.war_id,q.body_ro,q.body_ru,p.lang,q.attempts,q.lease_id FROM claimed q JOIN public.profiles p ON p.id=q.user_id WHERE q.status='sending'
$$;
REVOKE ALL ON FUNCTION public.claim_phone_push(int) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_phone_push(int) TO service_role;