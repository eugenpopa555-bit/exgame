ALTER TABLE public.notifications ADD COLUMN body_ro text, ADD COLUMN body_ru text;
CREATE OR REPLACE FUNCTION public.send_global_announcement(_ro text, _ru text, _event uuid, _admin uuid)
RETURNS TABLE(recipients integer, queued integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE n integer; devices integer;
BEGIN
 IF NOT public.has_role(_admin, 'superadmin') OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_admin AND NOT banned) THEN RAISE EXCEPTION 'Forbidden'; END IF;
 IF length(trim(coalesce(_ro,''))) + length(trim(coalesce(_ru,''))) = 0 OR length(_ro)>500 OR length(_ru)>500 THEN RAISE EXCEPTION 'Invalid announcement'; END IF;
 INSERT INTO public.notifications(user_id,type,actor_name,body_ro,body_ru)
 SELECT id,'global_announcement','EX GAMING',trim(coalesce(_ro,'')),trim(coalesce(_ru,'')) FROM public.profiles WHERE NOT banned;
 GET DIAGNOSTICS n=ROW_COUNT;
 SELECT public.queue_global_phone_push(trim(coalesce(_ro,'')),trim(coalesce(_ru,'')),_event) INTO devices;
 INSERT INTO public.audit_logs(admin_id,action,target,details) VALUES(_admin,'global_announcement',_event::text,jsonb_build_object('recipients',n,'queued',devices));
 RETURN QUERY SELECT n,devices;
END $$;
REVOKE ALL ON FUNCTION public.send_global_announcement(text,text,uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_global_announcement(text,text,uuid,uuid) TO service_role;