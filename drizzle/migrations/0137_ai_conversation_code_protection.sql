ALTER TABLE public.ai_threads ADD COLUMN locked boolean NOT NULL DEFAULT false;
CREATE TABLE public.ai_thread_locks (thread_id uuid PRIMARY KEY REFERENCES public.ai_threads(id) ON DELETE CASCADE, code_hash text NOT NULL, failed integer NOT NULL DEFAULT 0, blocked_until timestamptz);
CREATE TABLE public.ai_thread_unlocks (thread_id uuid NOT NULL REFERENCES public.ai_threads(id) ON DELETE CASCADE, session_id text NOT NULL, expires_at timestamptz NOT NULL, PRIMARY KEY(thread_id,session_id));
GRANT ALL ON public.ai_thread_locks, public.ai_thread_unlocks TO service_role;
ALTER TABLE public.ai_thread_locks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_thread_unlocks ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.ai_thread_can_read(p_thread uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.ai_threads t WHERE t.id=p_thread AND t.user_id=(select auth.uid()) AND (NOT t.locked OR EXISTS(SELECT 1 FROM public.ai_thread_unlocks u WHERE u.thread_id=t.id AND u.session_id=(select auth.jwt()->>'session_id') AND u.expires_at>now()))) $$;
REVOKE ALL ON FUNCTION public.ai_thread_can_read(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ai_thread_can_read(uuid) TO authenticated;
CREATE FUNCTION public.ai_thread_code(p_thread uuid,p_action text,p_code text DEFAULT '') RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,extensions AS $$
DECLARE v_locked boolean; v_lock public.ai_thread_locks%ROWTYPE; v_session text:=auth.jwt()->>'session_id';
BEGIN
 IF auth.uid() IS NULL OR v_session IS NULL THEN RETURN 'denied'; END IF;
 SELECT locked INTO v_locked FROM public.ai_threads WHERE id=p_thread AND user_id=auth.uid() FOR UPDATE;
 IF NOT FOUND THEN RETURN 'denied'; END IF;
 IF p_action='status' THEN RETURN CASE WHEN public.ai_thread_can_read(p_thread) THEN 'open' ELSE 'locked' END; END IF;
 IF p_action='close' THEN DELETE FROM public.ai_thread_unlocks WHERE thread_id=p_thread AND session_id=v_session; RETURN 'ok'; END IF;
 IF p_code !~ '^[0-9]{6}$' THEN RETURN 'invalid'; END IF;
 IF p_action='set' AND NOT v_locked THEN
  INSERT INTO public.ai_thread_locks(thread_id,code_hash) VALUES(p_thread,extensions.crypt(p_code,extensions.gen_salt('bf',10)));
  UPDATE public.ai_threads SET locked=true WHERE id=p_thread;
  DELETE FROM public.ai_thread_unlocks WHERE thread_id=p_thread;
  RETURN 'ok';
 END IF;
 IF p_action NOT IN ('unlock','remove') OR NOT v_locked THEN RETURN 'denied'; END IF;
 SELECT * INTO v_lock FROM public.ai_thread_locks WHERE thread_id=p_thread FOR UPDATE;
 IF v_lock.blocked_until>now() THEN RETURN 'blocked'; END IF;
 IF extensions.crypt(p_code,v_lock.code_hash)<>v_lock.code_hash THEN
  UPDATE public.ai_thread_locks SET failed=CASE WHEN blocked_until IS NOT NULL AND blocked_until<=now() THEN 1 ELSE failed+1 END, blocked_until=CASE WHEN (CASE WHEN blocked_until IS NOT NULL AND blocked_until<=now() THEN 1 ELSE failed+1 END)>=5 THEN now()+interval '15 minutes' ELSE NULL END WHERE thread_id=p_thread;
  RETURN 'wrong';
 END IF;
 UPDATE public.ai_thread_locks SET failed=0,blocked_until=NULL WHERE thread_id=p_thread;
 IF p_action='remove' THEN
  UPDATE public.ai_threads SET locked=false WHERE id=p_thread;
  DELETE FROM public.ai_thread_locks WHERE thread_id=p_thread;
  DELETE FROM public.ai_thread_unlocks WHERE thread_id=p_thread;
 ELSE
  INSERT INTO public.ai_thread_unlocks(thread_id,session_id,expires_at) VALUES(p_thread,v_session,now()+interval '15 minutes') ON CONFLICT(thread_id,session_id) DO UPDATE SET expires_at=excluded.expires_at;
 END IF;
 RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION public.ai_thread_code(uuid,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ai_thread_code(uuid,text,text) TO authenticated;
ALTER POLICY "Players read own AI messages" ON public.ai_messages USING ((select auth.uid())=user_id AND public.ai_thread_can_read(thread_id));
CREATE FUNCTION public.ai_file_can_read(p_path text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT NOT EXISTS(SELECT 1 FROM public.ai_messages m JOIN public.ai_threads t ON t.id=m.thread_id WHERE t.user_id=(select auth.uid()) AND t.locked AND m.attachments @> jsonb_build_array(jsonb_build_object('path',p_path)) AND NOT public.ai_thread_can_read(t.id)) $$;
REVOKE ALL ON FUNCTION public.ai_file_can_read(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ai_file_can_read(text) TO authenticated;
ALTER POLICY "ai chat read own folder" ON storage.objects USING (bucket_id='ai-chat' AND (storage.foldername(name))[1]=(select auth.uid())::text AND public.ai_file_can_read(name));