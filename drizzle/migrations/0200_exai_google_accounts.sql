CREATE TABLE public.exai_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  google_sub text NOT NULL UNIQUE,
  email text NOT NULL,
  name text,
  picture text,
  blocked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.exai_sessions (
  token_hash text PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES public.exai_accounts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX exai_sessions_account_id_idx ON public.exai_sessions (account_id);
CREATE INDEX exai_sessions_expires_at_idx ON public.exai_sessions (expires_at);
CREATE TABLE public.exai_login_codes (
  code_hash text PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES public.exai_accounts(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX exai_login_codes_account_id_idx ON public.exai_login_codes (account_id);
CREATE TABLE public.exai_chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.exai_accounts(id) ON DELETE CASCADE,
  title text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX exai_chats_account_updated_idx ON public.exai_chats (account_id, updated_at DESC);
CREATE TABLE public.exai_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id uuid NOT NULL REFERENCES public.exai_chats(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX exai_messages_chat_created_idx ON public.exai_messages (chat_id, created_at);

REVOKE ALL ON public.exai_accounts, public.exai_sessions, public.exai_login_codes, public.exai_chats, public.exai_messages FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exai_accounts, public.exai_sessions, public.exai_login_codes, public.exai_chats, public.exai_messages TO service_role;
ALTER TABLE public.exai_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exai_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exai_login_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exai_chats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exai_messages ENABLE ROW LEVEL SECURITY;