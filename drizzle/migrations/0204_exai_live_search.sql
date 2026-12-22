CREATE TABLE public.exai_search_keys (
  provider text PRIMARY KEY CHECK (provider IN ('tmdb')),
  key_value text NOT NULL,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.exai_search_keys ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.exai_search_keys FROM anon, authenticated;
GRANT ALL ON public.exai_search_keys TO service_role;
COMMENT ON TABLE public.exai_search_keys IS 'Search provider keys saved from Admin; read only by server code.';

CREATE TABLE public.exai_live_cache (
  key text PRIMARY KEY,
  payload jsonb NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX exai_live_cache_expires_idx ON public.exai_live_cache (expires_at);
ALTER TABLE public.exai_live_cache ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.exai_live_cache FROM anon, authenticated;
GRANT ALL ON public.exai_live_cache TO service_role;
COMMENT ON TABLE public.exai_live_cache IS 'Search results kept for a while so the same search is not paid for twice; server only.';