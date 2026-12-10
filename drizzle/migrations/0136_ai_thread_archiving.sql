ALTER TABLE public.ai_threads ADD COLUMN archived boolean NOT NULL DEFAULT false;
GRANT UPDATE (archived) ON public.ai_threads TO authenticated;
COMMENT ON COLUMN public.ai_threads.archived IS 'Owner-managed archive state; messages remain readable only by their owner.';