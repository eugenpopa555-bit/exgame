ALTER TABLE public.site_settings ADD COLUMN maintenance_enabled boolean NOT NULL DEFAULT true;
CREATE OR REPLACE FUNCTION public.maintenance_status() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT COALESCE((SELECT maintenance_enabled FROM public.site_settings WHERE id = 1), false) $$;
REVOKE ALL ON FUNCTION public.maintenance_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.maintenance_status() TO anon, authenticated, service_role;