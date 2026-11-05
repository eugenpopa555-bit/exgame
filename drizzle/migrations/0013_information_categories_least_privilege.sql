REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.information_categories FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.information_categories FROM authenticated;
GRANT SELECT ON public.information_categories TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.information_categories TO authenticated;
GRANT ALL ON public.information_categories TO service_role;