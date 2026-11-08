ALTER TABLE public.notifications ADD COLUMN image_path text;
ALTER TABLE public.push_deliveries ADD COLUMN image_path text;
ALTER TABLE public.telegram_deliveries ADD COLUMN image_path text;
CREATE POLICY "announcement images recipient read" ON storage.objects FOR SELECT TO authenticated USING (bucket_id='site-media' AND EXISTS (SELECT 1 FROM public.notifications n WHERE n.user_id=auth.uid() AND n.type='global_announcement' AND n.image_path=name));
CREATE OR REPLACE FUNCTION public.send_global_announcement_with_image(_ro text,_ru text,_event uuid,_admin uuid,_image text DEFAULT NULL)
RETURNS TABLE(recipients integer,queued integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n integer; devices integer; ids uuid[];
BEGIN
 IF NOT public.has_role(_admin,'superadmin') OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_admin AND NOT banned) THEN RAISE EXCEPTION 'Forbidden'; END IF;
 IF length(trim(coalesce(_ro,'')))+length(trim(coalesce(_ru,'')))=0 OR length(_ro)>500 OR length(_ru)>500 THEN RAISE EXCEPTION 'Invalid announcement'; END IF;
 IF _image IS NOT NULL AND (_image !~ '^announcements/[0-9a-f-]{36}\.webp$' OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='site-media' AND name=_image AND owner_id=_admin::text)) THEN RAISE EXCEPTION 'Invalid image'; END IF;
 WITH inserted AS (INSERT INTO public.notifications(user_id,type,actor_name,body_ro,body_ru,image_path) SELECT id,'global_announcement','EX GAMING',trim(coalesce(_ro,'')),trim(coalesce(_ru,'')),_image FROM public.profiles WHERE NOT banned RETURNING id) SELECT count(*)::integer,array_agg(id) INTO n,ids FROM inserted;
 SELECT public.queue_global_phone_push(trim(coalesce(_ro,'')),trim(coalesce(_ru,'')),_event) INTO devices;
 UPDATE public.push_deliveries SET image_path=_image WHERE event_key='global:'||_event::text;
 UPDATE public.telegram_deliveries SET image_path=_image WHERE notification_id=ANY(ids);
 INSERT INTO public.audit_logs(admin_id,action,target,details) VALUES(_admin,'global_announcement',_event::text,jsonb_build_object('recipients',n,'queued',devices,'image',_image));
 RETURN QUERY SELECT n,devices;
END $$;
REVOKE ALL ON FUNCTION public.send_global_announcement_with_image(text,text,uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.send_global_announcement_with_image(text,text,uuid,uuid,text) TO service_role;