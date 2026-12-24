ALTER TABLE public.site_settings
  ADD COLUMN ai_daily_limits boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.site_settings.ai_daily_limits IS 'When true, the per-person and overall daily caps on EX AI usage (messages, pictures, voice, searches, maps, songs) apply; when false they are skipped. The credit pause still applies. Writes require a verified superadmin server function; a failed read keeps the caps on.';