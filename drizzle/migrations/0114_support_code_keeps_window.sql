CREATE OR REPLACE FUNCTION public.support_consume_code(_ticket uuid, _secret text, _code text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t public.support_tickets%ROWTYPE;
BEGIN
  SELECT * INTO t FROM public.support_tickets WHERE id = _ticket FOR UPDATE;
  IF t.id IS NULL OR t.secret_hash <> _secret OR t.user_id IS NULL OR t.code IS NULL OR t.status = 'closed'
     OR t.code_expires_at IS NULL OR t.code_expires_at <= clock_timestamp() OR t.code_attempts >= 5 THEN
    RETURN jsonb_build_object('error', 'expired');
  END IF;
  IF t.code <> _code THEN
    UPDATE public.support_tickets SET code_attempts = code_attempts + 1 WHERE id = t.id;
    RETURN jsonb_build_object('error', 'bad_code');
  END IF;
  -- Single use: the code is taken here; the caller closes the conversation once the password is saved.
  UPDATE public.support_tickets SET code = NULL, updated_at = clock_timestamp() WHERE id = t.id;
  RETURN jsonb_build_object('userId', t.user_id, 'uid', t.ff_uid, 'expiresAt', t.code_expires_at);
END $$;
REVOKE ALL ON FUNCTION public.support_consume_code(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.support_consume_code(uuid, text, text) TO service_role;