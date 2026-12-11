CREATE TABLE public.ai_voice_tickets (
  token uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.ai_voice_tickets TO service_role;

ALTER TABLE public.ai_voice_tickets ENABLE ROW LEVEL SECURITY;

CREATE INDEX ai_voice_tickets_expires_at_idx ON public.ai_voice_tickets(expires_at);