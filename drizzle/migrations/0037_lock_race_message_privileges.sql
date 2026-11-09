REVOKE ALL ON public.race_messages FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.race_messages FROM authenticated;