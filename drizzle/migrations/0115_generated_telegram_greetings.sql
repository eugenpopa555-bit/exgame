CREATE TABLE public.telegram_greeting_control(id boolean PRIMARY KEY DEFAULT true CHECK(id), paused boolean NOT NULL DEFAULT false,pause_reason text,lease_until timestamptz);
GRANT ALL ON public.telegram_greeting_control TO service_role;
ALTER TABLE public.telegram_greeting_control ENABLE ROW LEVEL SECURITY;
INSERT INTO public.telegram_greeting_control(id) VALUES(true);
CREATE TABLE public.telegram_greeting_images(greeting_date date NOT NULL,kind text NOT NULL CHECK(kind IN ('morning','day','evening')),status text NOT NULL DEFAULT 'generating' CHECK(status IN ('generating','ready','failed')),image_path text,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(greeting_date,kind));
GRANT ALL ON public.telegram_greeting_images TO service_role;
ALTER TABLE public.telegram_greeting_images ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.claim_telegram_greeting(_date date,_kind text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE ctl public.telegram_greeting_control; BEGIN
IF _kind NOT IN ('morning','day','evening') THEN RETURN false; END IF;
SELECT * INTO ctl FROM public.telegram_greeting_control WHERE id=true FOR UPDATE;
IF ctl.paused OR ctl.lease_until>now() THEN RETURN false; END IF;
IF EXISTS(SELECT 1 FROM public.telegram_greeting_images WHERE status='generating') THEN UPDATE public.telegram_greeting_control SET paused=true,pause_reason='unknown_outcome',lease_until=null WHERE id=true; RETURN false; END IF;
INSERT INTO public.telegram_greeting_images(greeting_date,kind) VALUES(_date,_kind) ON CONFLICT DO NOTHING;
IF NOT FOUND THEN RETURN false; END IF;
UPDATE public.telegram_greeting_control SET lease_until=now()+interval '15 minutes' WHERE id=true;
RETURN true; END $$;
REVOKE ALL ON FUNCTION public.claim_telegram_greeting(date,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_telegram_greeting(date,text) TO service_role;
CREATE FUNCTION public.finish_telegram_greeting(_date date,_kind text,_path text,_reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
PERFORM 1 FROM public.telegram_greeting_control WHERE id=true FOR UPDATE;
IF _path IS NOT NULL AND _path <> 'telegram-greetings/'||_date::text||'/'||_kind||'.jpg' THEN RAISE EXCEPTION 'invalid_path'; END IF;
UPDATE public.telegram_greeting_images SET status=CASE WHEN _path IS NULL THEN 'failed' ELSE 'ready' END,image_path=_path WHERE greeting_date=_date AND kind=_kind AND status='generating';
IF FOUND THEN UPDATE public.telegram_greeting_control SET lease_until=null,paused=CASE WHEN _path IS NULL THEN true ELSE paused END,pause_reason=CASE WHEN _path IS NULL THEN coalesce(_reason,'generation_failed') ELSE pause_reason END WHERE id=true; END IF;
END $$;
REVOKE ALL ON FUNCTION public.finish_telegram_greeting(date,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finish_telegram_greeting(date,text,text,text) TO service_role;