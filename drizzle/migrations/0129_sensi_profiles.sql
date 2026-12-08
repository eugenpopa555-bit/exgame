CREATE TABLE public.sensi_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 40),
  data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object' AND pg_column_size(data) < 24000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sensi_profiles_user_idx ON public.sensi_profiles (user_id, updated_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sensi_profiles TO authenticated;
GRANT ALL ON public.sensi_profiles TO service_role;
ALTER TABLE public.sensi_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players manage own sensitivity profiles" ON public.sensi_profiles
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.sensi_profiles_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF (SELECT count(*) FROM public.sensi_profiles WHERE user_id = NEW.user_id) >= 10 THEN
      RAISE EXCEPTION 'sensi_profile_limit';
    END IF;
  ELSE
    NEW.user_id := OLD.user_id;
    NEW.created_at := OLD.created_at;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER sensi_profiles_guard BEFORE INSERT OR UPDATE ON public.sensi_profiles
  FOR EACH ROW EXECUTE FUNCTION public.sensi_profiles_guard();