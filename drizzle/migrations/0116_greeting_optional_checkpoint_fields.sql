CREATE OR REPLACE FUNCTION public.finish_telegram_greeting(_date date,_kind text,_path text DEFAULT NULL,_reason text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
PERFORM 1 FROM public.telegram_greeting_control WHERE id=true FOR UPDATE;
IF _path IS NOT NULL AND _path <> 'telegram-greetings/'||_date::text||'/'||_kind||'.jpg' THEN RAISE EXCEPTION 'invalid_path'; END IF;
UPDATE public.telegram_greeting_images SET status=CASE WHEN _path IS NULL THEN 'failed' ELSE 'ready' END,image_path=_path WHERE greeting_date=_date AND kind=_kind AND status='generating';
IF FOUND THEN UPDATE public.telegram_greeting_control SET lease_until=null,paused=CASE WHEN _path IS NULL THEN true ELSE paused END,pause_reason=CASE WHEN _path IS NULL THEN coalesce(_reason,'generation_failed') ELSE pause_reason END WHERE id=true; END IF;
END $$;
REVOKE ALL ON FUNCTION public.finish_telegram_greeting(date,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finish_telegram_greeting(date,text,text,text) TO service_role;