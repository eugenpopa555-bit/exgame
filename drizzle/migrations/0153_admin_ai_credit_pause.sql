ALTER TABLE public.site_settings
  ADD COLUMN ai_credit_pause boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.site_settings.ai_credit_pause IS 'When true, new EX AI text, image and voice usage is paused instead of spending top-up credits. Writes require a verified superadmin server function; fail closed on read errors.';