ALTER TABLE public.messages ADD COLUMN voice_ms integer, ADD COLUMN voice_wave text;
ALTER TABLE public.messages ADD CONSTRAINT messages_voice_check CHECK ((voice_ms IS NULL AND voice_wave IS NULL) OR (image_path IS NOT NULL AND voice_ms BETWEEN 300 AND 185000 AND voice_wave ~ '^[0-9a-f]{8,64}$'));
ALTER TABLE public.kw_lobby_messages ADD COLUMN voice_ms integer, ADD COLUMN voice_wave text;
ALTER TABLE public.kw_lobby_messages ADD CONSTRAINT kw_lobby_messages_voice_check CHECK ((voice_ms IS NULL AND voice_wave IS NULL) OR (image_path IS NOT NULL AND voice_ms BETWEEN 300 AND 185000 AND voice_wave ~ '^[0-9a-f]{8,64}$'));

CREATE OR REPLACE FUNCTION public.guard_message()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE is_mod boolean;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF (SELECT count(*) FROM public.messages WHERE user_id = NEW.user_id AND created_at > now() - interval '10 seconds') >= 6 THEN
      RAISE EXCEPTION 'rate_limited';
    END IF;
    IF NEW.image_path IS NOT NULL AND auth.uid() IS NOT NULL AND (
      NEW.image_path !~ ('^' || NEW.clan_id::text || '/[0-9a-f-]{36}\.(webp|gif|jpg|png|mp4|mov|webm|m4a|weba)$')
      OR NOT public.chat_media_valid(NEW.image_path)
    ) THEN
      RAISE EXCEPTION 'invalid_media';
    END IF;
    -- A voice clip carries its length and wave; photos and videos never do.
    IF coalesce(NEW.image_path ~ '\.(m4a|weba)$', false) THEN
      IF NEW.voice_ms IS NULL OR NEW.voice_ms NOT BETWEEN 300 AND 185000 OR NEW.voice_wave IS NULL OR NEW.voice_wave !~ '^[0-9a-f]{8,64}$' THEN RAISE EXCEPTION 'invalid_voice'; END IF;
      NEW.body := NULL;
    ELSIF NEW.voice_ms IS NOT NULL OR NEW.voice_wave IS NOT NULL THEN
      RAISE EXCEPTION 'invalid_voice';
    END IF;
    RETURN NEW;
  END IF;
  is_mod := public.is_clan_leader(OLD.clan_id, auth.uid()) OR public.has_role(auth.uid(),'superadmin');
  IF NEW.pinned IS DISTINCT FROM OLD.pinned AND NOT is_mod THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NEW.body IS DISTINCT FROM OLD.body THEN
    IF OLD.user_id <> auth.uid() THEN RAISE EXCEPTION 'forbidden'; END IF;
    NEW.edited_at := now();
  END IF;
  NEW.voice_ms := OLD.voice_ms; NEW.voice_wave := OLD.voice_wave;
  IF OLD.voice_ms IS NOT NULL AND NOT NEW.deleted THEN NEW.image_path := OLD.image_path; NEW.body := NULL; END IF;
  IF NEW.deleted AND NOT OLD.deleted THEN NEW.body := NULL; NEW.image_path := NULL; NEW.pinned := false; NEW.voice_ms := NULL; NEW.voice_wave := NULL; END IF;
  IF OLD.deleted AND NOT NEW.deleted THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.kw_lobby_photo_access(_path text, _upload boolean DEFAULT false)
 RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$ DECLARE w uuid; u uuid; BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM profiles WHERE id=auth.uid() AND NOT banned) OR _path !~ '^lobby/[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|gif|m4a|weba)$' THEN RETURN false; END IF;
 BEGIN w:=split_part(_path,'/',2)::uuid; u:=split_part(_path,'/',3)::uuid; EXCEPTION WHEN invalid_text_representation THEN RETURN false; END;
 IF _upload THEN RETURN u=auth.uid() AND EXISTS(SELECT 1 FROM clan_wars WHERE id=w AND status='open' AND NOT lobby_closed); END IF;
 RETURN EXISTS(SELECT 1 FROM kw_lobby_messages m JOIN clan_wars cw ON cw.id=m.war_id WHERE m.war_id=w AND m.user_id=u AND m.image_path=_path);
 END $function$;

CREATE FUNCTION public.kw_lobby_send_voice(_war uuid, _path text, _ms integer, _wave text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ BEGIN
 IF NOT public.kw_lobby_photo_access(_path,true) OR _path !~ '\.(m4a|weba)$' OR split_part(_path,'/',2)::uuid<>_war THEN RAISE EXCEPTION 'Forbidden'; END IF;
 IF _ms IS NULL OR _ms NOT BETWEEN 300 AND 185000 OR _wave IS NULL OR _wave !~ '^[0-9a-f]{8,64}$' OR NOT public.chat_media_valid(_path) THEN RAISE EXCEPTION 'Invalid voice'; END IF;
 INSERT INTO kw_lobby_messages(war_id,user_id,body,image_path,voice_ms,voice_wave) VALUES(_war,auth.uid(),'',_path,_ms,_wave); END $function$;
REVOKE ALL ON FUNCTION public.kw_lobby_send_voice(uuid,text,integer,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.kw_lobby_send_voice(uuid,text,integer,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.kw_lobby_read(_war uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$ DECLARE w record; BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM profiles WHERE id=auth.uid() AND NOT banned) THEN RAISE EXCEPTION 'Forbidden'; END IF;
 SELECT id,status,lobby_closed INTO w FROM clan_wars WHERE id=_war; IF w.id IS NULL THEN RAISE EXCEPTION 'Unavailable'; END IF;
 RETURN jsonb_build_object('open',w.status='open' AND NOT w.lobby_closed,'canClose',public.kw_lobby_can_close(_war),'messages',coalesce((SELECT jsonb_agg(jsonb_build_object('id',m.id,'body',m.body,'imagePath',m.image_path,'voiceMs',m.voice_ms,'voiceWave',m.voice_wave,'createdAt',m.created_at,'userId',m.user_id,'nickname',p.ff_nickname,'avatar',p.avatar_url,'level',p.ff_level) ORDER BY m.created_at,m.id) FROM (SELECT * FROM kw_lobby_messages WHERE war_id=_war ORDER BY created_at DESC,id DESC LIMIT 200) m JOIN profiles p ON p.id=m.user_id),'[]')); END $function$;