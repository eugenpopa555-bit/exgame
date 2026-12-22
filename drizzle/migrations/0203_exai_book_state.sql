CREATE TABLE public.exai_book_state (
  account_id uuid NOT NULL REFERENCES public.exai_accounts(id) ON DELETE CASCADE,
  book_id integer NOT NULL CHECK (book_id > 0),
  title text NOT NULL DEFAULT '',
  chapter integer NOT NULL DEFAULT 0 CHECK (chapter >= 0),
  para integer NOT NULL DEFAULT 0 CHECK (para >= 0),
  marks jsonb NOT NULL DEFAULT '[]'::jsonb,
  notes jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, book_id)
);
REVOKE ALL ON public.exai_book_state FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exai_book_state TO service_role;
ALTER TABLE public.exai_book_state ENABLE ROW LEVEL SECURITY;