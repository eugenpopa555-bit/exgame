CREATE TABLE public.guild_join_intents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 guild_id text NOT NULL,
 region text NOT NULL,
 clan_name text NOT NULL,
 status text NOT NULL DEFAULT 'pending',
 clan_id uuid REFERENCES public.clans(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id, guild_id)
);
GRANT SELECT ON public.guild_join_intents TO authenticated;
GRANT ALL ON public.guild_join_intents TO service_role;
ALTER TABLE public.guild_join_intents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own guild requests" ON public.guild_join_intents FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE OR REPLACE FUNCTION public.is_clan_leader(_clan uuid, _user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (SELECT 1 FROM public.clans c JOIN public.profiles p ON p.id = c.leader_id WHERE c.id = _clan AND c.leader_id = _user AND c.status = 'approved' AND NOT p.banned AND (c.captain_match IS DISTINCT FROM false) AND (c.captain_id IS NULL OR c.captain_id = p.ff_uid))
$$;
ALTER POLICY "leader edits own clan" ON public.clans USING (public.is_clan_leader(id, auth.uid())) WITH CHECK (public.is_clan_leader(id, auth.uid()));
CREATE OR REPLACE FUNCTION public.deliver_guild_join_intents() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record;
BEGIN
 IF NEW.status <> 'approved' OR NEW.captain_match IS DISTINCT FROM true THEN RETURN NEW; END IF;
 FOR r IN SELECT i.*, p.ff_nickname FROM public.guild_join_intents i JOIN public.profiles p ON p.id=i.user_id WHERE i.guild_id=NEW.guild_id AND i.status='pending' AND i.user_id<>NEW.leader_id AND p.ff_guild_id=NEW.guild_id AND NOT p.banned FOR UPDATE OF i LOOP
  IF NOT EXISTS (SELECT 1 FROM public.clan_members WHERE user_id=r.user_id AND status='active' AND clan_id<>NEW.id) THEN
   INSERT INTO public.clan_members(clan_id,user_id,role,status) VALUES(NEW.id,r.user_id,'member','pending') ON CONFLICT(clan_id,user_id) DO UPDATE SET status='pending' WHERE clan_members.status<>'active';
   INSERT INTO public.notifications(user_id,type,clan_id,actor_name,clan_name) VALUES(NEW.leader_id,'join_request',NEW.id,r.ff_nickname,NEW.name);
   UPDATE public.guild_join_intents SET status='delivered',clan_id=NEW.id WHERE id=r.id;
  END IF;
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER deliver_guild_requests AFTER INSERT OR UPDATE ON public.clans FOR EACH ROW EXECUTE FUNCTION public.deliver_guild_join_intents();
CREATE OR REPLACE FUNCTION public.sync_verified_captain(_clan uuid, _captain text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.clans; next_id uuid;
BEGIN
 IF _captain IS NULL OR _captain !~ '^[0-9]{5,}$' THEN RETURN false; END IF;
 SELECT * INTO c FROM public.clans WHERE id=_clan FOR UPDATE;
 IF c.id IS NULL THEN RETURN false; END IF;
 SELECT id INTO next_id FROM public.profiles WHERE ff_uid=_captain AND NOT banned LIMIT 1;
 IF next_id IS NULL THEN
  UPDATE public.clan_members SET role='member' WHERE clan_id=c.id AND role='leader';
  UPDATE public.clans SET captain_id=_captain,captain_match=false WHERE id=c.id;
  RETURN false;
 END IF;
 UPDATE public.clan_members SET role='member' WHERE clan_id=c.id AND role='leader' AND user_id<>next_id;
 IF c.status='approved' THEN
  UPDATE public.clan_members SET status='removed' WHERE user_id=next_id AND status='active' AND clan_id<>c.id;
  INSERT INTO public.clan_members(clan_id,user_id,role,status) VALUES(c.id,next_id,'leader','active') ON CONFLICT(clan_id,user_id) DO UPDATE SET role='leader',status='active';
 END IF;
 UPDATE public.profiles SET ff_guild_id=c.guild_id WHERE id=next_id;
 UPDATE public.clans SET leader_id=next_id,captain_id=_captain,captain_match=true WHERE id=c.id;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.sync_verified_captain(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_verified_captain(uuid,text) TO service_role;
REVOKE ALL ON FUNCTION public.deliver_guild_join_intents() FROM PUBLIC, anon, authenticated;