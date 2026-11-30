CREATE TABLE public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  secret_hash text NOT NULL,
  ff_uid text NOT NULL,
  user_id uuid,
  nickname text,
  lang text NOT NULL DEFAULT 'ro',
  status text NOT NULL DEFAULT 'ai' CHECK (status IN ('ai','waiting','human','closed')),
  admin_id uuid,
  ip_hash text,
  ai_replies integer NOT NULL DEFAULT 0,
  images integer NOT NULL DEFAULT 0,
  code text,
  code_expires_at timestamptz,
  code_attempts integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.support_tickets TO service_role;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
CREATE INDEX support_tickets_status_idx ON public.support_tickets (status, updated_at DESC);
CREATE INDEX support_tickets_uid_idx ON public.support_tickets (ff_uid, created_at DESC);
CREATE INDEX support_tickets_ip_idx ON public.support_tickets (ip_hash, created_at DESC);

CREATE TABLE public.support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  sender text NOT NULL CHECK (sender IN ('user','ai','admin','system')),
  kind text NOT NULL DEFAULT 'text' CHECK (kind IN ('text','image','code','event')),
  body text NOT NULL DEFAULT '',
  image_path text,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
GRANT ALL ON public.support_messages TO service_role;
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;
CREATE INDEX support_messages_ticket_idx ON public.support_messages (ticket_id, created_at);

-- Admin issues a recovery code that lives for 60 seconds.
CREATE FUNCTION public.support_issue_code(_ticket uuid, _admin uuid, _code text) RETURNS timestamptz
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t public.support_tickets%ROWTYPE; e timestamptz;
BEGIN
  SELECT * INTO t FROM public.support_tickets WHERE id = _ticket FOR UPDATE;
  IF t.id IS NULL OR t.status <> 'human' OR t.user_id IS NULL OR _code !~ '^\d{6}$'
     OR NOT public.has_role(_admin, 'superadmin')
     OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = t.user_id AND NOT p.banned) THEN
    RETURN NULL;
  END IF;
  e := clock_timestamp() + interval '60 seconds';
  UPDATE public.support_tickets SET code = _code, code_expires_at = e, code_attempts = 0, updated_at = clock_timestamp() WHERE id = t.id;
  INSERT INTO public.support_messages (ticket_id, sender, kind) VALUES (t.id, 'admin', 'code');
  RETURN e;
END $$;
REVOKE ALL ON FUNCTION public.support_issue_code(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.support_issue_code(uuid, uuid, text) TO service_role;

-- The device holding the conversation secret uses the code once, within 60 seconds.
CREATE FUNCTION public.support_consume_code(_ticket uuid, _secret text, _code text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t public.support_tickets%ROWTYPE;
BEGIN
  SELECT * INTO t FROM public.support_tickets WHERE id = _ticket FOR UPDATE;
  IF t.id IS NULL OR t.secret_hash <> _secret OR t.user_id IS NULL OR t.code IS NULL
     OR t.code_expires_at IS NULL OR t.code_expires_at <= clock_timestamp() OR t.code_attempts >= 5 THEN
    RETURN jsonb_build_object('error', 'expired');
  END IF;
  IF t.code <> _code THEN
    UPDATE public.support_tickets SET code_attempts = code_attempts + 1 WHERE id = t.id;
    RETURN jsonb_build_object('error', 'bad_code');
  END IF;
  UPDATE public.support_tickets SET code = NULL, code_expires_at = NULL, status = 'closed', updated_at = clock_timestamp() WHERE id = t.id;
  INSERT INTO public.support_messages (ticket_id, sender, kind, body) VALUES (t.id, 'system', 'event', 'recovered');
  RETURN jsonb_build_object('userId', t.user_id, 'uid', t.ff_uid);
END $$;
REVOKE ALL ON FUNCTION public.support_consume_code(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.support_consume_code(uuid, text, text) TO service_role;

-- Tell linked superadmins when a player asks for a human.
CREATE FUNCTION public.notify_support_admin() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.telegram_deliveries (user_id, chat_id, event_key, body_ro, body_ru, destination_path)
  SELECT l.user_id, l.chat_id, 'support:' || NEW.id,
    'EX GAMING: un jucător (ID ' || NEW.ff_uid || ') cere suport uman. Deschide Admin → Suport.',
    'EX GAMING: игрок (ID ' || NEW.ff_uid || ') просит помощь оператора. Откройте Admin → Поддержка.',
    '/admin'
  FROM public.telegram_links l JOIN public.profiles p ON p.id = l.user_id
  WHERE NOT p.banned AND public.has_role(l.user_id, 'superadmin')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.notify_support_admin() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER support_admin_alert AFTER UPDATE OF status ON public.support_tickets
FOR EACH ROW WHEN (NEW.status = 'waiting' AND OLD.status IS DISTINCT FROM 'waiting')
EXECUTE FUNCTION public.notify_support_admin();