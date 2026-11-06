CREATE TABLE public.player_follows (
 follower_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 followed_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (follower_id, followed_id),
 CONSTRAINT no_self_follow CHECK (follower_id <> followed_id)
);
GRANT SELECT, INSERT, DELETE ON public.player_follows TO authenticated;
GRANT ALL ON public.player_follows TO service_role;
ALTER TABLE public.player_follows ENABLE ROW LEVEL SECURITY;
CREATE POLICY follows_read_own ON public.player_follows FOR SELECT TO authenticated USING (follower_id = auth.uid());
CREATE POLICY follows_insert_own ON public.player_follows FOR INSERT TO authenticated WITH CHECK (follower_id = auth.uid());
CREATE POLICY follows_delete_own ON public.player_follows FOR DELETE TO authenticated USING (follower_id = auth.uid());
CREATE INDEX player_follows_target_idx ON public.player_follows(followed_id);
ALTER TABLE public.notifications ADD COLUMN actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
CREATE FUNCTION public.notify_player_follow() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE actor text;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=NEW.followed_id AND NOT banned AND ff_uid IS NOT NULL) OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=NEW.follower_id AND NOT banned) THEN RAISE EXCEPTION 'invalid_player'; END IF;
 SELECT ff_nickname INTO actor FROM public.profiles WHERE id=NEW.follower_id;
 INSERT INTO public.notifications(user_id,type,actor_id,actor_name) VALUES (NEW.followed_id,'player_followed',NEW.follower_id,actor);
 RETURN NEW;
END $$;
CREATE TRIGGER player_follow_notification AFTER INSERT ON public.player_follows FOR EACH ROW EXECUTE FUNCTION public.notify_player_follow();
CREATE FUNCTION public.player_follow_state(_user uuid DEFAULT NULL, _uid text DEFAULT NULL) RETURNS TABLE(player_id uuid, followers bigint, following boolean, self boolean) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE target uuid; viewer uuid := auth.uid();
BEGIN
 IF viewer IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=viewer AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 SELECT id INTO target FROM public.profiles WHERE NOT banned AND ff_uid IS NOT NULL AND ((_user IS NOT NULL AND id=_user) OR (_user IS NULL AND ff_uid=_uid)) LIMIT 1;
 IF target IS NULL THEN RETURN; END IF;
 RETURN QUERY SELECT target, (SELECT count(*) FROM public.player_follows WHERE followed_id=target), EXISTS (SELECT 1 FROM public.player_follows WHERE follower_id=viewer AND followed_id=target), viewer=target;
END $$;
REVOKE ALL ON FUNCTION public.player_follow_state(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.player_follow_state(uuid,text) TO authenticated;
REVOKE ALL ON FUNCTION public.notify_player_follow() FROM PUBLIC, anon, authenticated;