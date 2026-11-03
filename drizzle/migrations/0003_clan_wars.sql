CREATE TABLE public.clan_wars (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_clan_id uuid NOT NULL REFERENCES public.clans(id) ON DELETE CASCADE,
  to_clan_id uuid REFERENCES public.clans(id) ON DELETE CASCADE,
  format text NOT NULL DEFAULT '4v4',
  rules text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open',
  from_closed boolean NOT NULL DEFAULT false,
  to_closed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  closed_at timestamptz
);
CREATE INDEX clan_wars_status_idx ON public.clan_wars(status, created_at DESC);
GRANT SELECT ON public.clan_wars TO anon, authenticated;
GRANT ALL ON public.clan_wars TO service_role;
ALTER TABLE public.clan_wars ENABLE ROW LEVEL SECURITY;
CREATE POLICY "wars readable" ON public.clan_wars FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.kw_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  war_id uuid NOT NULL REFERENCES public.clan_wars(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  author_name text,
  clan_id uuid,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX kw_messages_war_idx ON public.kw_messages(war_id, created_at);
GRANT SELECT ON public.kw_messages TO authenticated;
GRANT ALL ON public.kw_messages TO service_role;
ALTER TABLE public.kw_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "war leaders read" ON public.kw_messages FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.clan_wars w WHERE w.id = war_id AND (
    public.is_clan_leader(w.from_clan_id, auth.uid()) OR (w.to_clan_id IS NOT NULL AND public.is_clan_leader(w.to_clan_id, auth.uid()))
  ))
);

ALTER TABLE public.notifications ADD COLUMN war_id uuid REFERENCES public.clan_wars(id) ON DELETE CASCADE;

ALTER PUBLICATION supabase_realtime ADD TABLE public.clan_wars;
ALTER PUBLICATION supabase_realtime ADD TABLE public.kw_messages;