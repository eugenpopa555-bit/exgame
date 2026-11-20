ALTER TABLE public.password_reset_requests ADD COLUMN mode text NOT NULL DEFAULT 'admin' CHECK(mode IN ('admin','telegram')), ADD COLUMN code_hash text, ADD COLUMN expires_at timestamptz;
CREATE OR REPLACE FUNCTION public.create_telegram_reset(_uid text,_secret text,_code text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.profiles%ROWTYPE; c bigint; r uuid; e timestamptz;
BEGIN
SELECT * INTO p FROM public.profiles WHERE ff_uid=_uid AND NOT banned FOR UPDATE;
IF p.id IS NULL THEN RETURN NULL; END IF;
SELECT chat_id INTO c FROM public.telegram_links WHERE user_id=p.id;
IF c IS NULL OR EXISTS(SELECT 1 FROM public.password_reset_requests WHERE user_id=p.id AND created_at>clock_timestamp()-interval '60 seconds') THEN RETURN NULL; END IF;
UPDATE public.password_reset_requests SET status='rejected' WHERE user_id=p.id AND mode='telegram' AND status IN ('pending','approved');
e:=clock_timestamp()+interval '60 seconds';
INSERT INTO public.password_reset_requests(user_id,ff_uid,nickname,secret_hash,code_hash,mode,expires_at) VALUES(p.id,_uid,p.ff_nickname,_secret,_code,'telegram',e) RETURNING id INTO r;
RETURN jsonb_build_object('id',r,'chat',c,'lang',p.lang,'expiresAt',e);
END $$;
REVOKE ALL ON FUNCTION public.create_telegram_reset(text,text,text) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.create_telegram_reset(text,text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.consume_password_reset(_id uuid,_secret text,_code text,_hash text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.password_reset_requests%ROWTYPE;
BEGIN
SELECT * INTO r FROM public.password_reset_requests WHERE id=_id FOR UPDATE;
IF r.id IS NULL OR r.secret_hash<>_secret OR r.status<>'approved' OR r.attempts>=5 OR r.created_at<clock_timestamp()-interval '24 hours' OR (r.mode='telegram' AND (r.expires_at<=clock_timestamp() OR NOT EXISTS(SELECT 1 FROM public.telegram_links WHERE user_id=r.user_id))) THEN RETURN jsonb_build_object('error','expired'); END IF;
IF (r.mode='telegram' AND r.code_hash IS DISTINCT FROM _hash) OR (r.mode='admin' AND r.code IS DISTINCT FROM _code) THEN UPDATE public.password_reset_requests SET attempts=attempts+1 WHERE id=r.id; RETURN jsonb_build_object('error','bad_code'); END IF;
UPDATE public.password_reset_requests SET status='used',code=NULL,code_hash=NULL WHERE id=r.id;
RETURN jsonb_build_object('userId',r.user_id,'uid',r.ff_uid);
END $$;
REVOKE ALL ON FUNCTION public.consume_password_reset(uuid,text,text,text) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.consume_password_reset(uuid,text,text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.notify_password_reset_admin() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
INSERT INTO public.telegram_deliveries(user_id,chat_id,event_key,body_ro,body_ru,destination_path)
SELECT l.user_id,l.chat_id,'password-reset:'||NEW.id,'EX GAMING: cerere de recuperare a parolei pentru ID '||NEW.ff_uid||CASE WHEN NEW.mode='telegram' THEN '. Cod trimis prin Telegram; jucătorul își poate reseta singur parola.' ELSE '. Verifică identitatea jucătorului înainte de aprobare în Admin.' END,'EX GAMING: запрос восстановления пароля для ID '||NEW.ff_uid||CASE WHEN NEW.mode='telegram' THEN '. Код отправлен в Telegram.' ELSE '. Проверьте личность игрока перед одобрением в Admin.' END,'/admin'
FROM public.telegram_links l JOIN public.profiles p ON p.id=l.user_id WHERE NOT p.banned AND public.has_role(l.user_id,'superadmin') ON CONFLICT DO NOTHING;
RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.notify_password_reset_admin() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER password_reset_admin_alert AFTER INSERT ON public.password_reset_requests FOR EACH ROW EXECUTE FUNCTION public.notify_password_reset_admin();