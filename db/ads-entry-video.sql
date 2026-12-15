-- One full-screen ad when the Android app opens, shown from the same Interstitial block as the after-game ads.
-- The owner switches it in Admin; it is separate from the two rewarded entry ads that pay coins.
ALTER TABLE public.ad_settings
  ADD COLUMN IF NOT EXISTS entry_interstitial boolean NOT NULL DEFAULT true;
