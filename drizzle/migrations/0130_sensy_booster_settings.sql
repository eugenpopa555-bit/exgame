CREATE TABLE public.sensy_booster_settings (
  user_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object' AND pg_column_size(data) < 4000),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sensy_booster_settings TO authenticated;
GRANT ALL ON public.sensy_booster_settings TO service_role;
ALTER TABLE public.sensy_booster_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players manage own booster settings" ON public.sensy_booster_settings
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);