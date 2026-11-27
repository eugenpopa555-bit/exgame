CREATE TABLE public.ff_api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 40),
  key_value text NOT NULL CHECK (char_length(key_value) BETWEEN 8 AND 512),
  activated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.ff_api_keys FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.ff_api_keys TO service_role;
ALTER TABLE public.ff_api_keys ENABLE ROW LEVEL SECURITY;
CREATE INDEX ff_api_keys_activated_idx ON public.ff_api_keys (activated_at DESC);
COMMENT ON TABLE public.ff_api_keys IS 'Service-only Free Fire provider keys managed by superadmins; the row with the latest activated_at is in use. No policies on purpose.';