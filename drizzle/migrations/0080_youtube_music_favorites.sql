CREATE TABLE public.music_favorites (
 user_id uuid NOT NULL,
 video_id text NOT NULL CHECK (video_id ~ '^[A-Za-z0-9_-]{11}$'),
 title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 300),
 channel_title text NOT NULL CHECK (char_length(channel_title) <= 200),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (user_id, video_id)
);
GRANT SELECT, INSERT, DELETE ON public.music_favorites TO authenticated;
GRANT ALL ON public.music_favorites TO service_role;
ALTER TABLE public.music_favorites ENABLE ROW LEVEL SECURITY;
CREATE POLICY music_read_own ON public.music_favorites FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY music_add_own ON public.music_favorites FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY music_delete_own ON public.music_favorites FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));