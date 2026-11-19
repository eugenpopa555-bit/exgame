CREATE TABLE public.music_playlist (
 id boolean NOT NULL DEFAULT true PRIMARY KEY CHECK (id),
 playlist_id text NOT NULL CHECK (playlist_id ~ '^(PL|UU|OU)[A-Za-z0-9_-]{10,60}$'),
 updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.music_playlist TO authenticated;
GRANT ALL ON public.music_playlist TO service_role;
ALTER TABLE public.music_playlist ENABLE ROW LEVEL SECURITY;
CREATE POLICY music_playlist_read ON public.music_playlist FOR SELECT TO authenticated USING (true);
CREATE POLICY music_playlist_insert ON public.music_playlist FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'superadmin'));
CREATE POLICY music_playlist_update ON public.music_playlist FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'superadmin')) WITH CHECK (public.has_role(auth.uid(), 'superadmin'));