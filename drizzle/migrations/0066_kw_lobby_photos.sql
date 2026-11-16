ALTER TABLE public.kw_lobby_messages ADD COLUMN image_path text;
CREATE OR REPLACE FUNCTION public.kw_lobby_photo_access(_path text,_upload boolean DEFAULT false) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$ DECLARE w uuid; u uuid; BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM profiles WHERE id=auth.uid() AND NOT banned) OR _path !~ '^lobby/[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|gif)$' THEN RETURN false; END IF;
 BEGIN w:=split_part(_path,'/',2)::uuid; u:=split_part(_path,'/',3)::uuid; EXCEPTION WHEN invalid_text_representation THEN RETURN false; END;
 IF _upload THEN RETURN u=auth.uid() AND EXISTS(SELECT 1 FROM clan_wars WHERE id=w AND status='open' AND NOT lobby_closed); END IF;
 RETURN EXISTS(SELECT 1 FROM kw_lobby_messages m JOIN clan_wars cw ON cw.id=m.war_id WHERE m.war_id=w AND m.user_id=u AND m.image_path=_path);
 END $$;
CREATE POLICY "lobby photo upload" ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='chat-images' AND public.kw_lobby_photo_access(name,true));
CREATE POLICY "lobby photo read" ON storage.objects FOR SELECT TO authenticated USING(bucket_id='chat-images' AND public.kw_lobby_photo_access(name,false));
CREATE OR REPLACE FUNCTION public.kw_lobby_send_photo(_war uuid,_path text,_body text DEFAULT '') RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NOT public.kw_lobby_photo_access(_path,true) OR split_part(_path,'/',2)::uuid<>_war THEN RAISE EXCEPTION 'Forbidden'; END IF;
 IF length(coalesce(_body,''))>1000 THEN RAISE EXCEPTION 'Invalid'; END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='chat-images' AND name=_path AND owner_id=auth.uid()::text AND (metadata->>'size')::bigint BETWEEN 1 AND 5242880 AND metadata->>'mimetype' IN('image/jpeg','image/png','image/webp','image/gif')) THEN RAISE EXCEPTION 'Invalid photo'; END IF;
 INSERT INTO kw_lobby_messages(war_id,user_id,body,image_path) VALUES(_war,auth.uid(),btrim(coalesce(_body,'')),_path); END $$;
CREATE OR REPLACE FUNCTION public.kw_lobby_read(_war uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$ DECLARE w record; BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM profiles WHERE id=auth.uid() AND NOT banned) THEN RAISE EXCEPTION 'Forbidden'; END IF;
 SELECT id,status,lobby_closed INTO w FROM clan_wars WHERE id=_war; IF w.id IS NULL THEN RAISE EXCEPTION 'Unavailable'; END IF;
 RETURN jsonb_build_object('open',w.status='open' AND NOT w.lobby_closed,'canClose',public.kw_lobby_can_close(_war),'messages',coalesce((SELECT jsonb_agg(jsonb_build_object('id',m.id,'body',m.body,'imagePath',m.image_path,'createdAt',m.created_at,'userId',m.user_id,'nickname',p.ff_nickname,'avatar',p.avatar_url,'level',p.ff_level) ORDER BY m.created_at,m.id) FROM (SELECT * FROM kw_lobby_messages WHERE war_id=_war ORDER BY created_at DESC,id DESC LIMIT 200) m JOIN profiles p ON p.id=m.user_id),'[]')); END $$;
REVOKE ALL ON FUNCTION public.kw_lobby_photo_access(text,boolean),public.kw_lobby_send_photo(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.kw_lobby_photo_access(text,boolean),public.kw_lobby_send_photo(uuid,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.kw_lobby_photo_access(text,boolean),public.kw_lobby_send_photo(uuid,text,text) TO service_role;
NOTIFY pgrst,'reload schema';