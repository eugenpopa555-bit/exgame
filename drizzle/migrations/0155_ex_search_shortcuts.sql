CREATE TABLE public.search_shortcuts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 24),
  url text NOT NULL CHECK (url ~ '^https://[^\s"''<>]{4,300}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX search_shortcuts_user_idx ON public.search_shortcuts (user_id, created_at);
GRANT SELECT, INSERT, DELETE ON public.search_shortcuts TO authenticated;
GRANT ALL ON public.search_shortcuts TO service_role;
ALTER TABLE public.search_shortcuts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read own search shortcuts" ON public.search_shortcuts
  FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Players add own search shortcuts" ON public.search_shortcuts
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Players delete own search shortcuts" ON public.search_shortcuts
  FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.search_shortcuts_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  PERFORM 1 FROM public.profiles WHERE id = NEW.user_id FOR UPDATE;
  IF (SELECT count(*) FROM public.search_shortcuts WHERE user_id = NEW.user_id) >= 12 THEN
    RAISE EXCEPTION 'search_shortcut_limit';
  END IF;
  NEW.created_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER search_shortcuts_guard BEFORE INSERT ON public.search_shortcuts
  FOR EACH ROW EXECUTE FUNCTION public.search_shortcuts_guard();