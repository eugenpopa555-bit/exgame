ALTER TABLE public.clan_wars
  ADD COLUMN IF NOT EXISTS from_ready boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS to_ready boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS from_result text CHECK (from_result IN ('win','loss')),
  ADD COLUMN IF NOT EXISTS to_result text CHECK (to_result IN ('win','loss'));