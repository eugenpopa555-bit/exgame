CREATE TABLE public.translate_rooms (
  code text PRIMARY KEY CHECK (code ~ '^[1-9][0-9]{5}$'),
  secret uuid NOT NULL DEFAULT gen_random_uuid(),
  host_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  host_lang text NOT NULL CHECK (host_lang ~ '^[a-z]{2}$'),
  guest_lang text NOT NULL CHECK (guest_lang ~ '^[a-z]{2}$'),
  joined_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX translate_rooms_expires_at_idx ON public.translate_rooms (expires_at);
CREATE INDEX translate_rooms_host_id_idx ON public.translate_rooms (host_id);
ALTER TABLE public.translate_rooms ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.translate_rooms FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.translate_rooms TO service_role;