
CREATE TYPE public.app_role AS ENUM ('superadmin');
CREATE TYPE public.clan_status AS ENUM ('pending','approved','rejected','suspended');
CREATE TYPE public.member_status AS ENUM ('pending','active','removed');
CREATE TYPE public.winner_status AS ENUM ('pending','confirmed','delivered');

-- profiles
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  ff_region text,
  ff_uid text,
  ff_nickname text,
  ff_level int,
  ff_guild_id text,
  ff_status text NOT NULL DEFAULT 'none',
  ff_checked_at timestamptz,
  avatar_url text,
  lang text NOT NULL DEFAULT 'ro',
  banned boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ff_region, ff_uid)
);
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (avatar_url, lang) ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles readable by signed in" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "update own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, lang) VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'lang','ro')) ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- roles
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

-- clans
CREATE TABLE public.clans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  region text NOT NULL,
  guild_id text NOT NULL,
  name text,
  level int,
  member_num int,
  capacity int,
  captain_id text,
  captain_match boolean,
  logo_url text,
  status public.clan_status NOT NULL DEFAULT 'pending',
  leader_id uuid NOT NULL,
  leader_note text,
  points bigint,
  points_status text NOT NULL DEFAULT 'unavailable',
  points_updated_at timestamptz,
  api_status text NOT NULL DEFAULT 'unavailable',
  api_checked_at timestamptz,
  announcement text,
  require_leader_approval boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (region, guild_id)
);
GRANT SELECT ON public.clans TO anon, authenticated;
GRANT UPDATE (logo_url, announcement, require_leader_approval) ON public.clans TO authenticated;
GRANT ALL ON public.clans TO service_role;
ALTER TABLE public.clans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "approved clans public" ON public.clans FOR SELECT TO anon, authenticated USING (status = 'approved');
CREATE POLICY "leader sees own clan" ON public.clans FOR SELECT TO authenticated USING (leader_id = auth.uid());
CREATE POLICY "admin sees clans" ON public.clans FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'superadmin'));
CREATE POLICY "leader edits own clan" ON public.clans FOR UPDATE TO authenticated USING (leader_id = auth.uid() AND status = 'approved') WITH CHECK (leader_id = auth.uid());

-- members
CREATE TABLE public.clan_members (
  clan_id uuid NOT NULL REFERENCES public.clans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member',
  status public.member_status NOT NULL DEFAULT 'pending',
  last_read_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (clan_id, user_id)
);
CREATE UNIQUE INDEX one_active_clan ON public.clan_members(user_id) WHERE status = 'active';
GRANT SELECT ON public.clan_members TO authenticated;
GRANT UPDATE (last_read_at) ON public.clan_members TO authenticated;
GRANT ALL ON public.clan_members TO service_role;
ALTER TABLE public.clan_members ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_active_member(_clan uuid, _user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.clan_members m JOIN public.clans c ON c.id = m.clan_id
    JOIN public.profiles p ON p.id = m.user_id
    WHERE m.clan_id = _clan AND m.user_id = _user AND m.status = 'active' AND c.status = 'approved' AND NOT p.banned)
$$;
CREATE OR REPLACE FUNCTION public.is_clan_leader(_clan uuid, _user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.clans WHERE id = _clan AND leader_id = _user AND status = 'approved')
$$;

CREATE POLICY "own membership" ON public.clan_members FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "clanmates" ON public.clan_members FOR SELECT TO authenticated USING (public.is_active_member(clan_id, auth.uid()) OR public.is_clan_leader(clan_id, auth.uid()));
CREATE POLICY "admin members" ON public.clan_members FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'superadmin'));
CREATE POLICY "update own read marker" ON public.clan_members FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- invites
CREATE TABLE public.clan_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clan_id uuid NOT NULL REFERENCES public.clans(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.clan_invites TO authenticated;
GRANT ALL ON public.clan_invites TO service_role;
ALTER TABLE public.clan_invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "leader sees invites" ON public.clan_invites FOR SELECT TO authenticated USING (public.is_clan_leader(clan_id, auth.uid()));

-- messages
CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clan_id uuid NOT NULL REFERENCES public.clans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text,
  image_path text,
  reply_to uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  pinned boolean NOT NULL DEFAULT false,
  deleted boolean NOT NULL DEFAULT false,
  edited_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT body_len CHECK (body IS NULL OR char_length(body) <= 2000),
  CONSTRAINT has_content CHECK (body IS NOT NULL OR image_path IS NOT NULL)
);
CREATE INDEX messages_clan_time ON public.messages(clan_id, created_at DESC);
GRANT SELECT, INSERT ON public.messages TO authenticated;
GRANT UPDATE (body, edited_at, pinned, deleted) ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read" ON public.messages FOR SELECT TO authenticated USING (public.is_active_member(clan_id, auth.uid()) OR public.has_role(auth.uid(),'superadmin'));
CREATE POLICY "members write" ON public.messages FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND public.is_active_member(clan_id, auth.uid()) AND pinned = false AND deleted = false);
CREATE POLICY "author or mod update" ON public.messages FOR UPDATE TO authenticated
  USING ((user_id = auth.uid() AND public.is_active_member(clan_id, auth.uid())) OR public.is_clan_leader(clan_id, auth.uid()) OR public.has_role(auth.uid(),'superadmin'))
  WITH CHECK ((user_id = auth.uid() AND public.is_active_member(clan_id, auth.uid())) OR public.is_clan_leader(clan_id, auth.uid()) OR public.has_role(auth.uid(),'superadmin'));

CREATE OR REPLACE FUNCTION public.guard_message() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE is_mod boolean;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF (SELECT count(*) FROM public.messages WHERE user_id = NEW.user_id AND created_at > now() - interval '10 seconds') >= 6 THEN
      RAISE EXCEPTION 'rate_limited';
    END IF;
    RETURN NEW;
  END IF;
  is_mod := public.is_clan_leader(OLD.clan_id, auth.uid()) OR public.has_role(auth.uid(),'superadmin');
  IF NEW.pinned IS DISTINCT FROM OLD.pinned AND NOT is_mod THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NEW.body IS DISTINCT FROM OLD.body THEN
    IF OLD.user_id <> auth.uid() THEN RAISE EXCEPTION 'forbidden'; END IF;
    NEW.edited_at := now();
  END IF;
  IF NEW.deleted AND NOT OLD.deleted THEN NEW.body := NULL; NEW.image_path := NULL; NEW.pinned := false; END IF;
  IF OLD.deleted AND NOT NEW.deleted THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER messages_guard BEFORE INSERT OR UPDATE ON public.messages FOR EACH ROW EXECUTE FUNCTION public.guard_message();
ALTER TABLE public.messages REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;

CREATE TABLE public.message_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL,
  reason text,
  resolved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.message_reports TO authenticated;
GRANT UPDATE (resolved) ON public.message_reports TO authenticated;
GRANT ALL ON public.message_reports TO service_role;
ALTER TABLE public.message_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "report as member" ON public.message_reports FOR INSERT TO authenticated WITH CHECK (reporter_id = auth.uid() AND EXISTS (SELECT 1 FROM public.messages m WHERE m.id = message_id AND public.is_active_member(m.clan_id, auth.uid())));
CREATE POLICY "admin reads reports" ON public.message_reports FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'superadmin'));
CREATE POLICY "admin resolves reports" ON public.message_reports FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'superadmin'));

-- rounds & winners
CREATE TABLE public.rounds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title_ro text NOT NULL,
  title_ru text NOT NULL,
  prize_diamonds int NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  timezone text NOT NULL DEFAULT 'Europe/Chisinau',
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.rounds TO anon, authenticated;
GRANT ALL ON public.rounds TO service_role;
ALTER TABLE public.rounds ENABLE ROW LEVEL SECURITY;
CREATE POLICY "rounds public" ON public.rounds FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.winners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id uuid REFERENCES public.rounds(id) ON DELETE SET NULL,
  clan_id uuid NOT NULL REFERENCES public.clans(id) ON DELETE CASCADE,
  points bigint,
  prize_diamonds int NOT NULL,
  period_start timestamptz,
  period_end timestamptz,
  status public.winner_status NOT NULL DEFAULT 'pending',
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.winners TO anon, authenticated;
GRANT ALL ON public.winners TO service_role;
ALTER TABLE public.winners ENABLE ROW LEVEL SECURITY;
CREATE POLICY "confirmed winners public" ON public.winners FOR SELECT TO anon, authenticated USING (status <> 'pending');
CREATE POLICY "admin winners" ON public.winners FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'superadmin'));

CREATE TABLE public.site_settings (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  rules_ro text NOT NULL DEFAULT '',
  rules_ru text NOT NULL DEFAULT '',
  announcement_ro text NOT NULL DEFAULT '',
  announcement_ru text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.site_settings TO anon, authenticated;
GRANT ALL ON public.site_settings TO service_role;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "settings public" ON public.site_settings FOR SELECT TO anon, authenticated USING (true);
INSERT INTO public.site_settings (id) SELECT 1;

CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL,
  action text NOT NULL,
  target text,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO service_role;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin audit" ON public.audit_logs FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'superadmin'));

CREATE TABLE public.api_sync_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint text NOT NULL,
  status text NOT NULL,
  message text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.api_sync_logs TO authenticated;
GRANT ALL ON public.api_sync_logs TO service_role;
ALTER TABLE public.api_sync_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin api logs" ON public.api_sync_logs FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'superadmin'));

-- storage policies (buckets created separately)
CREATE POLICY "avatar upload own" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "avatar update own" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "avatar read" ON storage.objects FOR SELECT USING (bucket_id = 'avatars');
CREATE POLICY "logo upload leader" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'clan-logos' AND public.is_clan_leader(((storage.foldername(name))[1])::uuid, auth.uid()));
CREATE POLICY "logo read" ON storage.objects FOR SELECT USING (bucket_id = 'clan-logos');
CREATE POLICY "chat img upload" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'chat-images' AND public.is_active_member(((storage.foldername(name))[1])::uuid, auth.uid()));
CREATE POLICY "chat img read" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'chat-images' AND (public.is_active_member(((storage.foldername(name))[1])::uuid, auth.uid()) OR public.has_role(auth.uid(),'superadmin')));
