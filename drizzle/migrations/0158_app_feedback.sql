CREATE TABLE public.app_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('update', 'settings', 'review')),
  round integer NOT NULL DEFAULT 0,
  stars smallint CHECK (stars BETWEEN 1 AND 5),
  body text NOT NULL DEFAULT '' CHECK (char_length(body) <= 1000),
  device text CHECK (char_length(device) <= 200),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX app_feedback_user_idx ON public.app_feedback (user_id, kind, round);
CREATE INDEX app_feedback_created_idx ON public.app_feedback (created_at DESC);
GRANT ALL ON public.app_feedback TO service_role;
ALTER TABLE public.app_feedback ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.app_feedback IS 'Player feedback and star reviews; written and read only by caller-verified server functions.';

ALTER TABLE public.site_settings ADD COLUMN feedback_round integer NOT NULL DEFAULT 1;