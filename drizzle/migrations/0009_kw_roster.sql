ALTER TABLE public.clan_wars ADD COLUMN IF NOT EXISTS roster jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.clan_wars ADD COLUMN IF NOT EXISTS to_roster jsonb NOT NULL DEFAULT '[]'::jsonb;