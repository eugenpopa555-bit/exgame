-- Website advertising through Google AdSense: the owner's switch, the publisher code and the after-game slot.
-- AdMob codes (ca-app-pub-…/…) only work inside the installed Android app; a site needs its own AdSense publisher code.
ALTER TABLE public.ad_settings
  ADD COLUMN IF NOT EXISTS web_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS web_publisher_id text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS web_slot_after_game text NOT NULL DEFAULT '';

ALTER TABLE public.ad_settings DROP CONSTRAINT IF EXISTS ad_settings_web_publisher_check;
ALTER TABLE public.ad_settings ADD CONSTRAINT ad_settings_web_publisher_check
  CHECK (web_publisher_id = '' OR web_publisher_id ~ '^ca-pub-[0-9]{16}$');

ALTER TABLE public.ad_settings DROP CONSTRAINT IF EXISTS ad_settings_web_slot_check;
ALTER TABLE public.ad_settings ADD CONSTRAINT ad_settings_web_slot_check
  CHECK (web_slot_after_game = '' OR web_slot_after_game ~ '^[0-9]{10,20}$');
