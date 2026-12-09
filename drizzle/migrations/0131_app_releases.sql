CREATE TABLE public.app_releases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_name text NOT NULL,
  version_code integer NOT NULL,
  path text NOT NULL UNIQUE,
  size_bytes bigint NOT NULL,
  uploaded_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX app_releases_created_idx ON public.app_releases (created_at DESC);
GRANT ALL ON public.app_releases TO service_role;
ALTER TABLE public.app_releases ENABLE ROW LEVEL SECURITY;

CREATE POLICY "app release upload superadmin" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'app-releases' AND public.has_role(auth.uid(), 'superadmin'));
CREATE POLICY "app release read superadmin" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'app-releases' AND public.has_role(auth.uid(), 'superadmin'));