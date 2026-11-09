CREATE TABLE public.app_online_sessions (
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 session_id uuid NOT NULL,
 seen_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (user_id, session_id)
);
GRANT ALL ON public.app_online_sessions TO service_role;
REVOKE ALL ON public.app_online_sessions FROM anon, authenticated;
ALTER TABLE public.app_online_sessions ENABLE ROW LEVEL SECURITY;
CREATE INDEX app_online_sessions_seen ON public.app_online_sessions(seen_at);
CREATE FUNCTION public.touch_app_online(_session uuid, _active boolean DEFAULT true) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND NOT banned) THEN RAISE EXCEPTION 'Forbidden'; END IF;
 IF _active THEN
  DELETE FROM public.app_online_sessions WHERE user_id=auth.uid() AND seen_at < now()-interval '2 minutes';
  INSERT INTO public.app_online_sessions(user_id,session_id,seen_at) VALUES(auth.uid(),_session,now()) ON CONFLICT(user_id,session_id) DO UPDATE SET seen_at=now();
 ELSE
  DELETE FROM public.app_online_sessions WHERE user_id=auth.uid() AND session_id=_session;
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.touch_app_online(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.touch_app_online(uuid,boolean) TO authenticated;
CREATE FUNCTION public.race_online_candidates(_room uuid) RETURNS TABLE(user_id uuid,nickname text,level integer,avatar text,relation text,status text,role text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT p.id,p.ff_nickname,p.ff_level,p.avatar_url,'online'::text,m.status,m.role
 FROM public.profiles p LEFT JOIN public.race_room_members m ON m.room_id=_room AND m.user_id=p.id
 WHERE p.id<>auth.uid() AND NOT p.banned AND p.ff_uid IS NOT NULL
 AND EXISTS(SELECT 1 FROM public.race_rooms r WHERE r.id=_room AND r.host_id=auth.uid() AND r.status<>'closed')
 AND EXISTS(SELECT 1 FROM public.app_online_sessions s WHERE s.user_id=p.id AND s.seen_at>now()-interval '90 seconds')
 ORDER BY p.ff_nickname,p.id LIMIT 100
$$;
REVOKE ALL ON FUNCTION public.race_online_candidates(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.race_online_candidates(uuid) TO authenticated;