CREATE TABLE public.device_login_hints (
  device_key text PRIMARY KEY CHECK (device_key ~ '^[0-9a-f]{64}$'),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  ff_uid text NOT NULL CHECK (ff_uid ~ '^[0-9]{5,20}$'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.device_login_hints TO service_role;
ALTER TABLE public.device_login_hints ENABLE ROW LEVEL SECURITY;
CREATE INDEX device_login_hints_user_idx ON public.device_login_hints(user_id);

CREATE OR REPLACE FUNCTION public.remember_device_login(_device_key text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR _device_key IS NULL OR _device_key !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  INSERT INTO public.device_login_hints(device_key, user_id, ff_uid)
  SELECT _device_key, p.id, p.ff_uid
  FROM public.profiles p
  WHERE p.id = auth.uid() AND NOT p.banned AND p.ff_uid ~ '^[0-9]{5,20}$'
  ON CONFLICT (device_key) DO UPDATE
  SET user_id = EXCLUDED.user_id, ff_uid = EXCLUDED.ff_uid, updated_at = now();
END;
$$;
REVOKE ALL ON FUNCTION public.remember_device_login(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remember_device_login(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.read_device_login_hint(_device_key text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT h.ff_uid
  FROM public.device_login_hints h
  JOIN public.profiles p ON p.id = h.user_id
  WHERE _device_key IS NOT NULL AND _device_key ~ '^[0-9a-f]{64}$'
    AND h.device_key = _device_key AND NOT p.banned
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.read_device_login_hint(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.read_device_login_hint(text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.forget_device_login_hint(_device_key text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.device_login_hints
  WHERE _device_key IS NOT NULL AND _device_key ~ '^[0-9a-f]{64}$'
    AND device_key = _device_key;
$$;
REVOKE ALL ON FUNCTION public.forget_device_login_hint(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.forget_device_login_hint(text) TO anon, authenticated, service_role;