CREATE TABLE public.exai_video_jobs (
 message_id uuid PRIMARY KEY REFERENCES public.exai_messages(id) ON DELETE CASCADE,
 account_id uuid NOT NULL REFERENCES public.exai_accounts(id) ON DELETE CASCADE,
 job_id text,
 state text NOT NULL DEFAULT 'submitting' CHECK (state IN ('submitting','queued','in_progress','saving','completed','failed','unknown')),
 progress integer NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),
 path text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX exai_video_account_idx ON public.exai_video_jobs(account_id);
CREATE UNIQUE INDEX exai_video_one_active_idx ON public.exai_video_jobs(account_id) WHERE state IN ('submitting','queued','in_progress','saving','unknown');
REVOKE ALL ON public.exai_video_jobs FROM anon, authenticated;
GRANT ALL ON public.exai_video_jobs TO service_role;
ALTER TABLE public.exai_video_jobs ENABLE ROW LEVEL SECURITY;