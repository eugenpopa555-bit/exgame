CREATE TABLE public.guest_translate_link (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  key text CHECK (key IS NULL OR key ~ '^[A-Za-z0-9]{20,40}$'),
  enabled boolean NOT NULL DEFAULT false,
  daily_limit integer NOT NULL DEFAULT 20 CHECK (daily_limit BETWEEN 1 AND 200),
  owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.guest_translate_link ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.guest_translate_link FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.guest_translate_link TO service_role;
INSERT INTO public.guest_translate_link (id) VALUES (1);
ALTER TABLE public.ai_voice_tickets ADD COLUMN guest boolean NOT NULL DEFAULT false;