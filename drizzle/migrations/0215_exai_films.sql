CREATE TABLE public.exai_films (
 message_id uuid PRIMARY KEY REFERENCES public.exai_messages(id) ON DELETE CASCADE,
 account_id uuid NOT NULL REFERENCES public.exai_accounts(id) ON DELETE CASCADE,
 title text NOT NULL DEFAULT '',
 bible text NOT NULL DEFAULT '',
 scenes jsonb NOT NULL DEFAULT '[]'::jsonb,
 photos jsonb NOT NULL DEFAULT '[]'::jsonb,
 total integer NOT NULL CHECK (total BETWEEN 2 AND 60),
 done integer NOT NULL DEFAULT 0 CHECK (done >= 0),
 state text NOT NULL DEFAULT 'planning' CHECK (state IN ('planning','running','completed','failed','stopped','unknown')),
 step text NOT NULL DEFAULT 'idle' CHECK (step IN ('idle','submitting','queued','in_progress','saving')),
 job_id text,
 job_started_at timestamptz,
 progress integer NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
 chain boolean NOT NULL DEFAULT true,
 reason text CHECK (reason IS NULL OR reason IN ('credits','limit','plan','scene')),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (done <= total)
);
CREATE INDEX exai_films_account_idx ON public.exai_films(account_id);
CREATE UNIQUE INDEX exai_films_one_active_idx ON public.exai_films(account_id) WHERE state IN ('planning','running','unknown');
REVOKE ALL ON public.exai_films FROM anon, authenticated;
GRANT ALL ON public.exai_films TO service_role;
ALTER TABLE public.exai_films ENABLE ROW LEVEL SECURITY;