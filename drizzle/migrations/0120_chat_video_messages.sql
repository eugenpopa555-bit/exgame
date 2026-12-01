CREATE OR REPLACE FUNCTION public.dm_photo_access(_path text, _upload boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE a uuid; b uuid; BEGIN IF _path !~ '^dm/[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|gif|jpg|mp4|mov|webm)$' OR auth.uid() IS NULL THEN RETURN false; END IF; BEGIN a:=split_part(_path,'/',2)::uuid; b:=split_part(_path,'/',3)::uuid; EXCEPTION WHEN invalid_text_representation THEN RETURN false; END; IF _upload THEN RETURN a=auth.uid() AND public.dm_allowed(a,b) AND NOT EXISTS(SELECT 1 FROM profiles WHERE id=a AND banned); END IF; RETURN EXISTS(SELECT 1 FROM direct_messages WHERE image_path=_path AND NOT deleted AND auth.uid() IN(sender_id,recipient_id)); END $function$;

CREATE OR REPLACE FUNCTION public.chat_media_valid(_path text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS(
    SELECT 1 FROM storage.objects o
    WHERE o.bucket_id='chat-images' AND o.name=_path AND o.owner_id=auth.uid()::text AND (
      (_path ~ '\.(webp|gif|jpg|png)$' AND (o.metadata->>'size')::bigint<=5242880 AND o.metadata->>'mimetype' IN('image/webp','image/gif','image/jpeg','image/png'))
      OR (_path ~ '\.(mp4|mov|webm)$' AND (o.metadata->>'size')::bigint<=104857600 AND o.metadata->>'mimetype' IN('video/mp4','video/quicktime','video/webm'))
    )
  )
$function$;
REVOKE EXECUTE ON FUNCTION public.chat_media_valid(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_media_valid(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.dm_send_photo(_to uuid, _path text, _body text DEFAULT ''::text, _reply uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE _id uuid; BEGIN IF NOT public.dm_photo_access(_path,true) OR split_part(_path,'/',3)<>_to::text OR length(coalesce(_body,''))>2000 THEN RAISE EXCEPTION 'Forbidden'; END IF; IF NOT public.chat_media_valid(_path) THEN RAISE EXCEPTION 'Invalid photo'; END IF; IF _reply IS NOT NULL AND NOT EXISTS(SELECT 1 FROM direct_messages WHERE id=_reply AND auth.uid() IN(sender_id,recipient_id) AND _to IN(sender_id,recipient_id)) THEN _reply:=NULL; END IF; INSERT INTO direct_messages(sender_id,recipient_id,body,image_path,reply_to) VALUES(auth.uid(),_to,btrim(coalesce(_body,'')),_path,_reply) RETURNING id INTO _id; RETURN _id; END $function$;

CREATE OR REPLACE FUNCTION public.guard_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE is_mod boolean;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF (SELECT count(*) FROM public.messages WHERE user_id = NEW.user_id AND created_at > now() - interval '10 seconds') >= 6 THEN
      RAISE EXCEPTION 'rate_limited';
    END IF;
    IF NEW.image_path IS NOT NULL AND auth.uid() IS NOT NULL AND (
      NEW.image_path !~ ('^' || NEW.clan_id::text || '/[0-9a-f-]{36}\.(webp|gif|jpg|png|mp4|mov|webm)$')
      OR NOT public.chat_media_valid(NEW.image_path)
    ) THEN
      RAISE EXCEPTION 'invalid_media';
    END IF;
    RETURN NEW;
  END IF;
  is_mod := public.is_clan_leader(OLD.clan_id, auth.uid()) OR public.has_role(auth.uid(),'superadmin');
  IF NEW.pinned IS DISTINCT FROM OLD.pinned AND NOT is_mod THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NEW.body IS DISTINCT FROM OLD.body THEN
    IF OLD.user_id <> auth.uid() THEN RAISE EXCEPTION 'forbidden'; END IF;
    NEW.edited_at := now();
  END IF;
  IF NEW.deleted AND NOT OLD.deleted THEN NEW.body := NULL; NEW.image_path := NULL; NEW.pinned := false; END IF;
  IF OLD.deleted AND NOT NEW.deleted THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN NEW;
END $function$;