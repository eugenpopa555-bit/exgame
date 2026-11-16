ALTER TABLE public.voice_calls ADD COLUMN media_kind text NOT NULL DEFAULT 'audio' CHECK(media_kind IN('audio','video')), ADD COLUMN caller_joined_at timestamptz, ADD COLUMN recipient_joined_at timestamptz, ADD COLUMN connected_at timestamptz;
CREATE FUNCTION public.voice_session(_action text,_id uuid DEFAULT NULL,_peer uuid DEFAULT NULL,_kind text DEFAULT 'audio') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE u uuid:=auth.uid(); c public.voice_calls; r jsonb;
BEGIN
IF u IS NULL OR NOT EXISTS(SELECT 1 FROM profiles WHERE id=u AND NOT banned) THEN RAISE EXCEPTION 'Forbidden'; END IF;
IF _kind NOT IN('audio','video') THEN RAISE EXCEPTION 'Invalid media'; END IF;
IF _action='joined' THEN
SELECT * INTO c FROM voice_calls WHERE id=_id AND u IN(caller_id,recipient_id) FOR UPDATE;
IF c.id IS NULL OR c.status<>'accepted' OR NOT public.dm_allowed(c.caller_id,c.recipient_id) THEN RAISE EXCEPTION 'Forbidden'; END IF;
UPDATE voice_calls SET caller_joined_at=CASE WHEN caller_id=u THEN coalesce(caller_joined_at,now()) ELSE caller_joined_at END,recipient_joined_at=CASE WHEN recipient_id=u THEN coalesce(recipient_joined_at,now()) ELSE recipient_joined_at END WHERE id=c.id;
UPDATE voice_calls SET connected_at=coalesce(connected_at,now()) WHERE id=c.id AND caller_joined_at IS NOT NULL AND recipient_joined_at IS NOT NULL;
r:=public.voice_call('poll',_id,_peer);
ELSE
r:=public.voice_call(_action,_id,_peer);
IF _action='start' THEN UPDATE voice_calls SET media_kind=_kind WHERE id=(r->>'id')::uuid; END IF;
END IF;
IF r IS NULL THEN RETURN NULL; END IF;
SELECT * INTO c FROM voice_calls WHERE id=(r->>'id')::uuid;
RETURN r||jsonb_build_object('mediaKind',c.media_kind,'connectedAt',c.connected_at,'endedAt',c.ended_at);
END $$;
REVOKE ALL ON FUNCTION public.voice_session(text,uuid,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.voice_session(text,uuid,uuid,text) TO authenticated;
ALTER PUBLICATION supabase_realtime ADD TABLE public.voice_calls;
ALTER TABLE public.push_deliveries ADD COLUMN voice_call_id uuid REFERENCES public.voice_calls(id);
CREATE FUNCTION public.guard_voice_delivery() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF NEW.voice_call_id IS NOT NULL AND NEW.status IN('pending','sending') AND NOT EXISTS(SELECT 1 FROM public.voice_calls c JOIN public.profiles p ON p.id=c.recipient_id JOIN public.profiles a ON a.id=c.caller_id WHERE c.id=NEW.voice_call_id AND c.recipient_id=NEW.user_id AND c.status='ringing' AND c.created_at>now()-interval '60 seconds' AND NOT p.banned AND NOT a.banned AND public.dm_allowed(c.caller_id,c.recipient_id)) THEN NEW.status:='skipped'; END IF;
RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.guard_voice_delivery() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER voice_push_guard BEFORE INSERT OR UPDATE ON public.push_deliveries FOR EACH ROW EXECUTE FUNCTION public.guard_voice_delivery();
CREATE FUNCTION public.queue_voice_delivery() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE n text; BEGIN
IF NEW.status<>'ringing' THEN RETURN NEW; END IF;
SELECT ff_nickname INTO n FROM public.profiles WHERE id=NEW.caller_id;
INSERT INTO public.push_deliveries(event_key,token,user_id,kind,body_ro,body_ru,destination_path,voice_call_id)
SELECT 'call:'||NEW.id,d.token,NEW.recipient_id,'global',coalesce(n,'EX GAMING')||' te sună.',coalesce(n,'EX GAMING')||' звонит.', '/mesaje?dm='||NEW.caller_id,NEW.id FROM public.push_devices d WHERE d.user_id=NEW.recipient_id ON CONFLICT DO NOTHING;
RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.queue_voice_delivery() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER voice_incoming_push AFTER INSERT ON public.voice_calls FOR EACH ROW EXECUTE FUNCTION public.queue_voice_delivery();