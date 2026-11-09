CREATE TABLE public.race_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.race_rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  author_name text,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX race_messages_room_idx ON public.race_messages(room_id, created_at);
GRANT SELECT ON public.race_messages TO authenticated;
GRANT ALL ON public.race_messages TO service_role;
ALTER TABLE public.race_messages ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.can_chat_race(_room uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.race_room_members m
    JOIN public.race_rooms r ON r.id=m.room_id AND r.status<>'closed'
    WHERE m.room_id=_room AND m.user_id=_user AND m.status='accepted'
  )
$$;

CREATE POLICY "accepted race members read messages" ON public.race_messages
FOR SELECT TO authenticated USING (public.can_chat_race(room_id, auth.uid()));

CREATE OR REPLACE FUNCTION public.send_race_message(_room uuid, _body text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); p public.profiles; clean text;
BEGIN
  clean := btrim(coalesce(_body,''));
  IF clean='' OR char_length(clean)>1000 OR NOT public.can_chat_race(_room,me) THEN RETURN 'invalid'; END IF;
  SELECT * INTO p FROM public.profiles WHERE id=me AND NOT banned;
  IF p.id IS NULL THEN RETURN 'invalid'; END IF;
  INSERT INTO public.race_messages(room_id,user_id,author_name,body)
  VALUES (_room,me,p.ff_nickname,clean);
  RETURN 'ok';
END $$;

REVOKE EXECUTE ON FUNCTION public.can_chat_race(uuid,uuid), public.send_race_message(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_chat_race(uuid,uuid), public.send_race_message(uuid,text) TO authenticated;
ALTER TABLE public.race_messages REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.race_messages;