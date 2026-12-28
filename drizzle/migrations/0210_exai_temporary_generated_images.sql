ALTER TABLE public.exai_media_files
  ADD COLUMN IF NOT EXISTS expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS expired_at timestamptz,
  ADD COLUMN IF NOT EXISTS purged_at timestamptz;

COMMENT ON COLUMN public.exai_media_files.expires_at IS 'Set only for a generated picture not yet saved by its owner; NULL means permanent.';

CREATE INDEX IF NOT EXISTS exai_media_files_expiry_idx ON public.exai_media_files (expires_at) WHERE expires_at IS NOT NULL AND purged_at IS NULL;

-- Marks unsaved generated pictures past their term as expired and hands their paths to the server job that removes the files.
-- A row whose storage removal failed is handed out again on the next run. Saved pictures (expires_at NULL) are never returned.
CREATE OR REPLACE FUNCTION public.exai_claim_expired_images(_limit integer)
RETURNS TABLE(id uuid, path text)
LANGUAGE sql
SET search_path = public
AS $$
  UPDATE public.exai_media_files f
     SET deleted_at = coalesce(f.deleted_at, now()), expired_at = coalesce(f.expired_at, now())
   WHERE f.id IN (
     SELECT c.id FROM public.exai_media_files c
      WHERE c.expires_at IS NOT NULL AND c.expires_at <= now() AND c.purged_at IS NULL
        AND (c.deleted_at IS NULL OR c.expired_at IS NOT NULL)
      ORDER BY c.expires_at
      LIMIT greatest(1, least(coalesce(_limit, 100), 500))
      FOR UPDATE SKIP LOCKED)
  RETURNING f.id, f.path;
$$;

REVOKE ALL ON FUNCTION public.exai_claim_expired_images(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.exai_claim_expired_images(integer) TO service_role;