CREATE TABLE public.player_socials (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('tiktok','instagram','facebook','telegram','vk')),
  handle text NOT NULL CHECK (char_length(handle) BETWEEN 1 AND 200),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.player_socials TO authenticated;
GRANT ALL ON public.player_socials TO service_role;
ALTER TABLE public.player_socials ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in players read social links" ON public.player_socials FOR SELECT TO authenticated USING (true);
CREATE POLICY "Own social insert" ON public.player_socials FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Own social update" ON public.player_socials FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Own social delete" ON public.player_socials FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.player_social_link(_user uuid DEFAULT NULL, _uid text DEFAULT NULL)
RETURNS TABLE(player_id uuid, platform text, handle text, self boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, s.platform, s.handle, p.id = auth.uid()
  FROM public.profiles p LEFT JOIN public.player_socials s ON s.user_id = p.id
  WHERE auth.uid() IS NOT NULL AND p.banned = false
    AND ((_user IS NOT NULL AND p.id = _user) OR (_user IS NULL AND _uid IS NOT NULL AND p.ff_uid = _uid))
  LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.player_social_link(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.player_social_link(uuid, text) TO authenticated;