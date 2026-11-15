ALTER TABLE public.notifications ADD COLUMN link_label text, ADD COLUMN link_url text;
ALTER TABLE public.telegram_deliveries ADD COLUMN link_label text, ADD COLUMN link_url text;
CREATE OR REPLACE FUNCTION public.send_global_announcement_with_link(_ro text,_ru text,_event uuid,_admin uuid,_image text DEFAULT NULL,_link_label text DEFAULT NULL,_link_url text DEFAULT NULL)
RETURNS TABLE(recipients integer,queued integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n integer; devices integer; ids uuid[]; label text:=nullif(trim(_link_label),''); target text:=nullif(trim(_link_url),'');
BEGIN
 IF NOT public.has_role(_admin,'superadmin') OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_admin AND NOT banned) THEN RAISE EXCEPTION 'Forbidden'; END IF;
 IF length(trim(coalesce(_ro,'')))+length(trim(coalesce(_ru,'')))=0 OR length(_ro)>500 OR length(_ru)>500 THEN RAISE EXCEPTION 'Invalid announcement'; END IF;
 IF (label IS NULL) <> (target IS NULL) OR length(label)>60 OR length(target)>2048 OR (target IS NOT NULL AND target !~ '^https://[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}(:[0-9]{1,5})?([/?#][^[:space:]]*)?$') THEN RAISE EXCEPTION 'Invalid HTTPS link'; END IF;
 IF _image IS NOT NULL AND (_image !~ '^announcements/[0-9a-f-]{36}\.webp$' OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='site-media' AND name=_image AND owner_id=_admin::text)) THEN RAISE EXCEPTION 'Invalid image'; END IF;
 WITH inserted AS (INSERT INTO public.notifications(user_id,type,actor_name,body_ro,body_ru,image_path,link_label,link_url) SELECT id,'global_announcement','EX GAMING',trim(coalesce(_ro,'')),trim(coalesce(_ru,'')),_image,label,target FROM public.profiles WHERE NOT banned RETURNING id) SELECT count(*)::integer,array_agg(id) INTO n,ids FROM inserted;
 SELECT public.queue_global_phone_push(trim(coalesce(_ro,'')),trim(coalesce(_ru,'')),_event) INTO devices;
 UPDATE public.push_deliveries SET image_path=_image WHERE event_key='global:'||_event::text;
 UPDATE public.telegram_deliveries SET image_path=_image,link_label=label,link_url=target WHERE notification_id=ANY(ids);
 INSERT INTO public.audit_logs(admin_id,action,target,details) VALUES(_admin,'global_announcement',_event::text,jsonb_build_object('recipients',n,'queued',devices,'image',_image,'link_label',label,'link_url',target));
 RETURN QUERY SELECT n,devices;
END $$;
REVOKE ALL ON FUNCTION public.send_global_announcement_with_link(text,text,uuid,uuid,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.send_global_announcement_with_link(text,text,uuid,uuid,text,text,text) TO service_role;