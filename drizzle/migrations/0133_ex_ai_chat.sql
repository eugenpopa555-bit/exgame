CREATE TABLE public.ai_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT '' CHECK (char_length(title) <= 120),
  pinned boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_threads_user_updated_idx ON public.ai_threads (user_id, updated_at DESC);
GRANT SELECT, DELETE ON public.ai_threads TO authenticated;
GRANT UPDATE (title, pinned) ON public.ai_threads TO authenticated;
GRANT ALL ON public.ai_threads TO service_role;
ALTER TABLE public.ai_threads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read own AI threads" ON public.ai_threads FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Players rename or pin own AI threads" ON public.ai_threads FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Players delete own AI threads" ON public.ai_threads FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TABLE public.ai_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES public.ai_threads(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  body text NOT NULL DEFAULT '' CHECK (char_length(body) <= 24000),
  attachments jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(attachments) = 'array' AND pg_column_size(attachments) < 8000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_messages_thread_created_idx ON public.ai_messages (thread_id, created_at);
CREATE INDEX ai_messages_user_created_idx ON public.ai_messages (user_id, created_at DESC);
GRANT SELECT ON public.ai_messages TO authenticated;
GRANT ALL ON public.ai_messages TO service_role;
ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read own AI messages" ON public.ai_messages FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);

CREATE POLICY "ai chat upload own folder" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'ai-chat' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "ai chat read own folder" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'ai-chat' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "ai chat delete own folder" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'ai-chat' AND (storage.foldername(name))[1] = (select auth.uid())::text);