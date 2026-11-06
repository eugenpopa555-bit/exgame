CREATE TABLE public.telegram_links (user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE, chat_id bigint UNIQUE NOT NULL CHECK(chat_id>0), linked_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.telegram_links TO service_role;
ALTER TABLE public.telegram_links ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.telegram_link_tokens (user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE, token_hash text UNIQUE NOT NULL, expires_at timestamptz NOT NULL);
GRANT ALL ON public.telegram_link_tokens TO service_role;
ALTER TABLE public.telegram_link_tokens ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.telegram_deliveries (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, chat_id bigint NOT NULL, event_key text NOT NULL, notification_id uuid REFERENCES public.notifications(id) ON DELETE CASCADE, war_id uuid REFERENCES public.clan_wars(id), body_ro text NOT NULL, body_ru text NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sending','sent','failed','skipped')), attempts integer NOT NULL DEFAULT 0, available_at timestamptz NOT NULL DEFAULT now(), lease_id uuid, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,event_key));
GRANT ALL ON public.telegram_deliveries TO service_role;
ALTER TABLE public.telegram_deliveries ENABLE ROW LEVEL SECURITY;
CREATE INDEX telegram_queue_pending ON public.telegram_deliveries(status,available_at);
CREATE FUNCTION public.consume_telegram_link(_hash text,_chat bigint) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE u uuid; BEGIN
IF _chat<=0 THEN RETURN false; END IF;
SELECT t.user_id INTO u FROM public.telegram_link_tokens t JOIN public.profiles p ON p.id=t.user_id WHERE t.token_hash=_hash AND t.expires_at>now() AND NOT p.banned FOR UPDATE OF t;
IF u IS NULL OR EXISTS(SELECT 1 FROM public.telegram_links WHERE chat_id=_chat AND user_id<>u) THEN RETURN false; END IF;
INSERT INTO public.telegram_links(user_id,chat_id) VALUES(u,_chat) ON CONFLICT(user_id) DO UPDATE SET chat_id=excluded.chat_id,linked_at=now();
DELETE FROM public.telegram_link_tokens WHERE user_id=u;
INSERT INTO public.telegram_deliveries(user_id,chat_id,event_key,body_ro,body_ru) VALUES(u,_chat,'linked:'||gen_random_uuid(),'Telegram conectat la EX GAMING. Vei primi aici alertele tale.','Telegram подключён к EX GAMING. Здесь будут твои уведомления.'); RETURN true; END $$;
REVOKE ALL ON FUNCTION public.consume_telegram_link(text,bigint) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.consume_telegram_link(text,bigint) TO service_role;
CREATE FUNCTION public.enqueue_telegram_notification() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE ro text; ru text; BEGIN
IF NEW.type<>'global_announcement' AND NEW.type NOT LIKE 'kw%' THEN RETURN NEW; END IF;
ro:=CASE WHEN NEW.type='global_announcement' THEN coalesce(nullif(NEW.body_ro,''),NEW.body_ru) ELSE 'KW: '||coalesce(NEW.clan_name,'EX GAMING')||' — '||CASE NEW.type WHEN 'kw_challenge' THEN 'cerere de meci' WHEN 'kw_member_request' THEN 'un membru a propus un meci' WHEN 'kw_room_invite' THEN 'invitație în cameră' WHEN 'kw_accepted' THEN 'meci acceptat' WHEN 'kw_rejected' THEN 'meci respins' WHEN 'kw_req_approved' THEN 'cerere aprobată' WHEN 'kw_req_denied' THEN 'cerere respinsă' ELSE 'actualizare meci' END END;
ru:=CASE WHEN NEW.type='global_announcement' THEN coalesce(nullif(NEW.body_ru,''),NEW.body_ro) ELSE 'KW: '||coalesce(NEW.clan_name,'EX GAMING')||' — '||CASE NEW.type WHEN 'kw_challenge' THEN 'вызов на матч' WHEN 'kw_member_request' THEN 'участник предложил матч' WHEN 'kw_room_invite' THEN 'приглашение в комнату' WHEN 'kw_accepted' THEN 'матч принят' WHEN 'kw_rejected' THEN 'матч отклонён' WHEN 'kw_req_approved' THEN 'заявка одобрена' WHEN 'kw_req_denied' THEN 'заявка отклонена' ELSE 'обновление матча' END END;
INSERT INTO public.telegram_deliveries(user_id,chat_id,event_key,notification_id,war_id,body_ro,body_ru) SELECT l.user_id,l.chat_id,'notification:'||NEW.id,NEW.id,NEW.war_id,coalesce(ro,'EX GAMING'),coalesce(ru,'EX GAMING') FROM public.telegram_links l JOIN public.profiles p ON p.id=l.user_id WHERE l.user_id=NEW.user_id AND NOT p.banned ON CONFLICT DO NOTHING; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.enqueue_telegram_notification() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER telegram_notification_queue AFTER INSERT ON public.notifications FOR EACH ROW EXECUTE FUNCTION public.enqueue_telegram_notification();
CREATE FUNCTION public.enqueue_telegram_war() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE a text; b text; win text; lose text; ro text; ru text; ev text; BEGIN
SELECT coalesce(name,guild_id) INTO a FROM public.clans WHERE id=NEW.from_clan_id;
SELECT coalesce(name,guild_id) INTO b FROM public.clans WHERE id=NEW.to_clan_id;
IF NEW.from_ready AND NEW.to_ready AND ((NEW.from_result='win' AND NEW.to_result='loss') OR (NEW.from_result='loss' AND NEW.to_result='win')) AND (TG_OP='INSERT' OR OLD.from_result IS DISTINCT FROM NEW.from_result OR OLD.to_result IS DISTINCT FROM NEW.to_result) THEN
win:=CASE WHEN NEW.from_result='win' THEN a ELSE b END; lose:=CASE WHEN NEW.from_result='loss' THEN a ELSE b END;
ro:='KW '||a||' vs '||b||' · '||NEW.format||E'\nCâștigător: '||win||E'\nA pierdut: '||lose||E'\nRezultat confirmat de ambii lideri.';
ru:='KW '||a||' vs '||b||' · '||NEW.format||E'\nПобедитель: '||win||E'\nПроиграл: '||lose||E'\nРезультат подтверждён обоими лидерами.'; ev:='result:'||NEW.id;
ELSIF NEW.status IN ('open','pending','active') AND (TG_OP='INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
ro:='KW: '||a||CASE WHEN b IS NULL THEN ' — provocare deschisă' ELSE ' vs '||b END||' · '||NEW.format;
ru:='KW: '||a||CASE WHEN b IS NULL THEN ' — открытый вызов' ELSE ' vs '||b END||' · '||NEW.format; ev:='war:'||NEW.id||':'||NEW.status;
ELSE RETURN NEW; END IF;
INSERT INTO public.telegram_deliveries(user_id,chat_id,event_key,war_id,body_ro,body_ru) SELECT l.user_id,l.chat_id,ev,NEW.id,ro,ru FROM public.telegram_links l JOIN public.profiles p ON p.id=l.user_id WHERE NOT p.banned AND (public.is_active_member(NEW.from_clan_id,l.user_id) OR public.is_active_member(NEW.to_clan_id,l.user_id)) ON CONFLICT DO NOTHING; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.enqueue_telegram_war() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER telegram_war_queue AFTER INSERT OR UPDATE ON public.clan_wars FOR EACH ROW EXECUTE FUNCTION public.enqueue_telegram_war();
CREATE FUNCTION public.claim_telegram_alerts() RETURNS TABLE(id uuid,chat_id bigint,body_ro text,body_ru text,lang text,war_id uuid,attempts integer,lease_id uuid) LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
WITH candidates AS (SELECT q.id FROM public.telegram_deliveries q WHERE q.status IN ('pending','sending') AND q.available_at<=now() AND q.attempts<5 ORDER BY q.created_at LIMIT 20 FOR UPDATE SKIP LOCKED), claimed AS (
UPDATE public.telegram_deliveries q SET status=CASE WHEN EXISTS(SELECT 1 FROM public.telegram_links l JOIN public.profiles p ON p.id=l.user_id WHERE l.user_id=q.user_id AND l.chat_id=q.chat_id AND NOT p.banned AND (q.notification_id IS NULL OR EXISTS(SELECT 1 FROM public.notifications n WHERE n.id=q.notification_id AND n.user_id=q.user_id)) AND (q.war_id IS NULL OR EXISTS(SELECT 1 FROM public.clan_wars w WHERE w.id=q.war_id AND (public.is_active_member(w.from_clan_id,q.user_id) OR public.is_active_member(w.to_clan_id,q.user_id) OR public.can_enter_kw(w.id,q.user_id))))) THEN 'sending' ELSE 'skipped' END,attempts=q.attempts+1,available_at=now()+interval '2 minutes',lease_id=gen_random_uuid() FROM candidates c WHERE q.id=c.id RETURNING q.*)
SELECT q.id,q.chat_id,q.body_ro,q.body_ru,p.lang,q.war_id,q.attempts,q.lease_id FROM claimed q JOIN public.profiles p ON p.id=q.user_id WHERE q.status='sending' $$;
REVOKE ALL ON FUNCTION public.claim_telegram_alerts() FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.claim_telegram_alerts() TO service_role;