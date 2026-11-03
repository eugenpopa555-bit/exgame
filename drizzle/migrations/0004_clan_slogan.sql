ALTER TABLE public.clans ADD COLUMN IF NOT EXISTS slogan text CHECK (slogan IS NULL OR char_length(slogan) <= 50);
GRANT UPDATE (slogan) ON public.clans TO authenticated;