CREATE OR REPLACE FUNCTION public.search_shortcuts_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF (SELECT count(*) FROM public.search_shortcuts WHERE user_id = NEW.user_id) >= 12 THEN
    RAISE EXCEPTION 'search_shortcut_limit';
  END IF;
  NEW.created_at := now();
  RETURN NEW;
END $$;