CREATE FUNCTION public.voice_history(_peer uuid) RETURNS SETOF public.voice_calls LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
SELECT c.* FROM public.voice_calls c WHERE auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND NOT p.banned) AND ((c.caller_id=auth.uid() AND c.recipient_id=_peer) OR (c.recipient_id=auth.uid() AND c.caller_id=_peer)) AND c.status IN('ended','declined','missed') ORDER BY c.created_at DESC LIMIT 20;
$$;
REVOKE ALL ON FUNCTION public.voice_history(uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.voice_history(uuid) TO authenticated;
ALTER TABLE public.telegram_deliveries ADD COLUMN missed_call_id uuid REFERENCES public.voice_calls(id) ON DELETE CASCADE;
CREATE FUNCTION public.normalize_unanswered_call() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
IF OLD.status='ringing' AND NEW.status='ended' AND NEW.accepted_at IS NULL THEN NEW.status:='missed'; END IF; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.normalize_unanswered_call() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER voice_unanswered BEFORE UPDATE ON public.voice_calls FOR EACH ROW EXECUTE FUNCTION public.normalize_unanswered_call();
CREATE FUNCTION public.missed_call_delivery_allowed(_call uuid,_user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
SELECT EXISTS(SELECT 1 FROM public.voice_calls c JOIN public.profiles a ON a.id=c.caller_id JOIN public.profiles b ON b.id=c.recipient_id WHERE c.id=_call AND c.recipient_id=_user AND c.status='missed' AND c.accepted_at IS NULL AND NOT a.banned AND NOT b.banned AND public.dm_allowed(c.caller_id,c.recipient_id));
$$;
REVOKE ALL ON FUNCTION public.missed_call_delivery_allowed(uuid,uuid) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.missed_call_delivery_allowed(uuid,uuid) TO service_role;
CREATE FUNCTION public.queue_missed_call() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE n text; BEGIN
IF NEW.status<>'missed' OR OLD.status='missed' OR NOT public.missed_call_delivery_allowed(NEW.id,NEW.recipient_id) THEN RETURN NEW; END IF;
SELECT coalesce(ff_nickname,'EX GAMING') INTO n FROM public.profiles WHERE id=NEW.caller_id;
INSERT INTO public.telegram_deliveries(user_id,chat_id,event_key,body_ro,body_ru,destination_path,missed_call_id) SELECT NEW.recipient_id,l.chat_id,'missed-call:'||NEW.id,'Ai pierdut un apel de la '||n||'.','Пропущенный звонок от '||n||'.','/mesaje?dm='||NEW.caller_id,NEW.id FROM public.telegram_links l WHERE l.user_id=NEW.recipient_id ON CONFLICT DO NOTHING;
RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.queue_missed_call() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER voice_missed_telegram AFTER UPDATE ON public.voice_calls FOR EACH ROW EXECUTE FUNCTION public.queue_missed_call();
CREATE FUNCTION public.guard_missed_call_delivery() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF NEW.missed_call_id IS NOT NULL AND NEW.status IN('pending','sending') AND NOT public.missed_call_delivery_allowed(NEW.missed_call_id,NEW.user_id) THEN NEW.status:='skipped'; END IF; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.guard_missed_call_delivery() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER telegram_missed_call_guard BEFORE INSERT OR UPDATE ON public.telegram_deliveries FOR EACH ROW EXECUTE FUNCTION public.guard_missed_call_delivery();
CREATE FUNCTION public.expire_unanswered_calls() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$ UPDATE public.voice_calls SET status='missed',ended_at=now() WHERE status='ringing' AND created_at<=now()-interval '60 seconds'; $$;
REVOKE ALL ON FUNCTION public.expire_unanswered_calls() FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.expire_unanswered_calls() TO service_role;