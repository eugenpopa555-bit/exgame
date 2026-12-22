CREATE TABLE public.exai_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid,
  email text NOT NULL,
  name text,
  kind text NOT NULL CHECK (kind IN ('like','wish','problem')),
  body text NOT NULL CHECK (char_length(body) BETWEEN 3 AND 2000),
  device text NOT NULL DEFAULT '',
  lang text NOT NULL DEFAULT 'ro',
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','done')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX exai_feedback_created_idx ON public.exai_feedback (created_at DESC, id);
ALTER TABLE public.exai_feedback ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.exai_feedback FROM anon, authenticated;
GRANT ALL ON public.exai_feedback TO service_role;
COMMENT ON TABLE public.exai_feedback IS 'Messages EX AI account holders send to the owner (what they like, what to add, problems). Server-only: read and written through verified server functions.';