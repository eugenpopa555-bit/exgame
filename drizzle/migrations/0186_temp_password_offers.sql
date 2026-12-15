CREATE TABLE public.temp_password_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  ff_uid text NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz
);
CREATE INDEX temp_password_offers_open_idx ON public.temp_password_offers (ff_uid) WHERE consumed_at IS NULL;
CREATE INDEX temp_password_offers_user_idx ON public.temp_password_offers (user_id);
GRANT ALL ON public.temp_password_offers TO service_role;
ALTER TABLE public.temp_password_offers ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.temp_password_offers IS 'Administrator-sent, single-use, short-lived offers to show a temporary password on the sign-in screen. Service role only; no policies on purpose.';

CREATE FUNCTION public.temp_password_offer_put(_admin uuid, _user uuid, _ff_uid text)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _until timestamptz := now() + interval '10 minutes';
BEGIN
  UPDATE public.temp_password_offers SET consumed_at = now() WHERE user_id = _user AND consumed_at IS NULL;
  INSERT INTO public.temp_password_offers (user_id, ff_uid, created_by, expires_at) VALUES (_user, _ff_uid, _admin, _until);
  RETURN _until;
END $$;

CREATE FUNCTION public.temp_password_offer_pending(_ff_uid text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.temp_password_offers WHERE ff_uid = _ff_uid AND consumed_at IS NULL AND expires_at > now());
$$;

CREATE FUNCTION public.temp_password_offer_claim(_ff_uid text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _user uuid;
BEGIN
  UPDATE public.temp_password_offers SET consumed_at = now()
  WHERE id = (
    SELECT id FROM public.temp_password_offers
    WHERE ff_uid = _ff_uid AND consumed_at IS NULL AND expires_at > now()
    ORDER BY created_at DESC LIMIT 1 FOR UPDATE SKIP LOCKED
  )
  RETURNING user_id INTO _user;
  RETURN _user;
END $$;

REVOKE ALL ON FUNCTION public.temp_password_offer_put(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.temp_password_offer_pending(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.temp_password_offer_claim(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.temp_password_offer_put(uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.temp_password_offer_pending(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.temp_password_offer_claim(text) TO service_role;