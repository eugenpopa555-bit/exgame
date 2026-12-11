ALTER TABLE public.ai_messages ADD COLUMN liked boolean NOT NULL DEFAULT false;

CREATE FUNCTION public.ai_message_like(p_message uuid, p_liked boolean) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_done boolean;
BEGIN
  UPDATE public.ai_messages m SET liked = COALESCE(p_liked, false)
  WHERE m.id = p_message AND m.user_id = (select auth.uid()) AND m.role = 'assistant'
    AND public.ai_thread_can_read(m.thread_id)
  RETURNING true INTO v_done;
  RETURN COALESCE(v_done, false);
END $$;
REVOKE ALL ON FUNCTION public.ai_message_like(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ai_message_like(uuid, boolean) TO authenticated;