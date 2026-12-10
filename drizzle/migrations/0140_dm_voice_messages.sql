ALTER TABLE public.direct_messages ADD COLUMN voice_ms integer, ADD COLUMN voice_wave text;
ALTER TABLE public.direct_messages ADD CONSTRAINT direct_messages_voice_check CHECK ((voice_ms IS NULL AND voice_wave IS NULL) OR (image_path IS NOT NULL AND voice_ms BETWEEN 300 AND 185000 AND voice_wave ~ '^[0-9a-f]{8,64}$'));

CREATE OR REPLACE FUNCTION public.chat_media_valid(_path text)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT EXISTS(
    SELECT 1 FROM storage.objects o
    WHERE o.bucket_id='chat-images' AND o.name=_path AND o.owner_id=auth.uid()::text AND (
      (_path ~ '\.(webp|gif|jpg|png)$' AND (o.metadata->>'size')::bigint<=5242880 AND o.metadata->>'mimetype' IN('image/webp','image/gif','image/jpeg','image/png'))
      OR (_path ~ '\.(mp4|mov|webm)$' AND (o.metadata->>'size')::bigint<=104857600 AND o.metadata->>'mimetype' IN('video/mp4','video/quicktime','video/webm'))
      OR (_path ~ '\.(m4a|weba)$' AND (o.metadata->>'size')::bigint<=4194304 AND o.metadata->>'mimetype' IN('audio/mp4','audio/webm'))
    )
  )
$function$;

CREATE OR REPLACE FUNCTION public.dm_photo_access(_path text, _upload boolean DEFAULT false)
 RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$ DECLARE a uuid; b uuid; BEGIN IF _path !~ '^dm/[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|gif|jpg|mp4|mov|webm|m4a|weba)$' OR auth.uid() IS NULL THEN RETURN false; END IF; BEGIN a:=split_part(_path,'/',2)::uuid; b:=split_part(_path,'/',3)::uuid; EXCEPTION WHEN invalid_text_representation THEN RETURN false; END; IF _upload THEN RETURN a=auth.uid() AND public.dm_allowed(a,b) AND NOT EXISTS(SELECT 1 FROM profiles WHERE id=a AND banned); END IF; RETURN EXISTS(SELECT 1 FROM direct_messages WHERE image_path=_path AND NOT deleted AND auth.uid() IN(sender_id,recipient_id)); END $function$;

CREATE OR REPLACE FUNCTION public.dm_send_photo(_to uuid, _path text, _body text DEFAULT ''::text, _reply uuid DEFAULT NULL::uuid)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ DECLARE _id uuid; BEGIN IF NOT public.dm_photo_access(_path,true) OR _path ~ '\.(m4a|weba)$' OR split_part(_path,'/',3)<>_to::text OR length(coalesce(_body,''))>2000 THEN RAISE EXCEPTION 'Forbidden'; END IF; IF NOT public.chat_media_valid(_path) THEN RAISE EXCEPTION 'Invalid photo'; END IF; IF _reply IS NOT NULL AND NOT EXISTS(SELECT 1 FROM direct_messages WHERE id=_reply AND auth.uid() IN(sender_id,recipient_id) AND _to IN(sender_id,recipient_id)) THEN _reply:=NULL; END IF; INSERT INTO direct_messages(sender_id,recipient_id,body,image_path,reply_to) VALUES(auth.uid(),_to,btrim(coalesce(_body,'')),_path,_reply) RETURNING id INTO _id; RETURN _id; END $function$;

CREATE FUNCTION public.dm_send_voice(_to uuid, _path text, _ms integer, _wave text, _reply uuid DEFAULT NULL::uuid)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ DECLARE _id uuid; BEGIN IF NOT public.dm_photo_access(_path,true) OR _path !~ '\.(m4a|weba)$' OR split_part(_path,'/',3)<>_to::text THEN RAISE EXCEPTION 'Forbidden'; END IF; IF _ms IS NULL OR _ms NOT BETWEEN 300 AND 185000 OR _wave IS NULL OR _wave !~ '^[0-9a-f]{8,64}$' OR NOT public.chat_media_valid(_path) THEN RAISE EXCEPTION 'Invalid voice'; END IF; IF _reply IS NOT NULL AND NOT EXISTS(SELECT 1 FROM direct_messages WHERE id=_reply AND auth.uid() IN(sender_id,recipient_id) AND _to IN(sender_id,recipient_id)) THEN _reply:=NULL; END IF; INSERT INTO direct_messages(sender_id,recipient_id,body,image_path,reply_to,voice_ms,voice_wave) VALUES(auth.uid(),_to,'',_path,_reply,_ms,_wave) RETURNING id INTO _id; RETURN _id; END $function$;
REVOKE ALL ON FUNCTION public.dm_send_voice(uuid,text,integer,text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dm_send_voice(uuid,text,integer,text,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.dm_inbox()
 RETURNS TABLE(peer_id uuid, nickname text, avatar text, level integer, clan_name text, last_body text, last_at timestamp with time zone, last_mine boolean, unread bigint)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
WITH me AS (SELECT auth.uid() AS u), peers AS (
  SELECT CASE WHEN sender_id=(SELECT u FROM me) THEN recipient_id ELSE sender_id END AS p FROM public.direct_messages WHERE (SELECT u FROM me) IN (sender_id,recipient_id)
  UNION SELECT CASE WHEN requester_id=(SELECT u FROM me) THEN addressee_id ELSE requester_id END FROM public.friendships WHERE status='accepted' AND (SELECT u FROM me) IN (requester_id,addressee_id)
  UNION SELECT followed_id FROM public.player_follows WHERE follower_id=(SELECT u FROM me)
  UNION SELECT follower_id FROM public.player_follows WHERE followed_id=(SELECT u FROM me))
SELECT pr.id,pr.ff_nickname,pr.avatar_url,pr.ff_level,(SELECT c.name FROM public.clans c WHERE c.guild_id=pr.ff_guild_id AND c.status='approved' LIMIT 1),
  CASE WHEN l.voice_ms IS NOT NULL THEN '🎤 '||(l.voice_ms/60000)||':'||lpad(((l.voice_ms/1000)%60)::text,2,'0') WHEN l.body='' AND l.image_path IS NOT NULL THEN '📷' ELSE l.body END,
  l.created_at,l.sender_id=(SELECT u FROM me),(SELECT count(*) FROM public.direct_messages d WHERE d.sender_id=pr.id AND d.recipient_id=(SELECT u FROM me) AND d.read_at IS NULL AND NOT d.deleted)
FROM peers JOIN public.profiles pr ON pr.id=peers.p AND NOT pr.banned
LEFT JOIN LATERAL (SELECT body,created_at,sender_id,image_path,voice_ms FROM public.direct_messages m WHERE NOT m.deleted AND ((m.sender_id=(SELECT u FROM me) AND m.recipient_id=pr.id) OR (m.sender_id=pr.id AND m.recipient_id=(SELECT u FROM me))) ORDER BY created_at DESC LIMIT 1) l ON true
WHERE (SELECT u FROM me) IS NOT NULL AND pr.id<>(SELECT u FROM me)
ORDER BY l.created_at DESC NULLS LAST, pr.ff_nickname LIMIT 200 $function$;