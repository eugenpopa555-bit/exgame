ALTER TABLE public.profiles ADD COLUMN ff_clan_data jsonb, ADD COLUMN ff_sync_after timestamptz;
COMMENT ON COLUMN public.profiles.ff_clan_data IS 'Minimal last verified game guild; service-written, never a client membership claim.';
COMMENT ON COLUMN public.clans.require_leader_approval IS 'DEPRECATED: membership follows verified game affiliation automatically.';
ALTER TABLE public.clans ALTER COLUMN require_leader_approval SET DEFAULT false;
REVOKE UPDATE (require_leader_approval) ON public.clans FROM authenticated;
CREATE INDEX profiles_verified_guild ON public.profiles(ff_guild_id) WHERE NOT banned;
CREATE INDEX profiles_affiliation_refresh ON public.profiles(ff_sync_after) WHERE ff_uid IS NOT NULL AND NOT banned;

CREATE OR REPLACE FUNCTION public.is_active_member(_clan uuid, _user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT EXISTS(SELECT 1 FROM public.clan_members m JOIN public.clans c ON c.id=m.clan_id JOIN public.profiles p ON p.id=m.user_id WHERE c.id=_clan AND p.id=_user AND m.status='active' AND c.status='approved' AND NOT p.banned AND p.ff_guild_id=c.guild_id AND p.ff_checked_at IS NOT NULL);
$$;
CREATE OR REPLACE FUNCTION public.is_clan_leader(_clan uuid, _user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT EXISTS(SELECT 1 FROM public.clans c JOIN public.profiles p ON p.id=c.leader_id WHERE c.id=_clan AND p.id=_user AND c.status='approved' AND NOT p.banned AND c.captain_match=true AND c.captain_id=p.ff_uid AND p.ff_guild_id=c.guild_id AND p.ff_checked_at IS NOT NULL);
$$;

CREATE FUNCTION public.reconcile_game_memberships(_user uuid DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE p record; target uuid; rank text;
BEGIN
 FOR p IN SELECT x.* FROM public.profiles x WHERE (_user IS NULL OR x.id=_user) ORDER BY x.id FOR UPDATE LOOP
  target := NULL;
  IF NOT p.banned AND p.ff_uid IS NOT NULL AND p.ff_checked_at IS NOT NULL AND (p.ff_status='verified' OR p.ff_clan_data->>'id'=p.ff_guild_id) THEN
   SELECT c.id, CASE WHEN c.captain_id=p.ff_uid THEN 'leader' ELSE 'member' END INTO target, rank FROM public.clans c WHERE c.guild_id=p.ff_guild_id AND c.status='approved' ORDER BY c.created_at,c.id LIMIT 1;
  ELSIF NOT p.banned AND p.ff_status='unavailable' THEN
   UPDATE public.clan_members m SET role='member' WHERE m.user_id=p.id AND m.role='leader' AND NOT EXISTS(SELECT 1 FROM public.clans c WHERE c.id=m.clan_id AND c.captain_id=p.ff_uid AND c.guild_id=p.ff_guild_id);
   CONTINUE;
  END IF;
  UPDATE public.clan_members m SET status='removed',role='member' WHERE m.user_id=p.id AND m.status IN('active','pending') AND (target IS NULL OR m.clan_id<>target);
  IF target IS NOT NULL THEN
   INSERT INTO public.clan_members(clan_id,user_id,role,status) VALUES(target,p.id,rank,'active') ON CONFLICT(clan_id,user_id) DO UPDATE SET role=EXCLUDED.role,status='active' WHERE clan_members.role IS DISTINCT FROM EXCLUDED.role OR clan_members.status<>'active';
  END IF;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.reconcile_game_memberships(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reconcile_game_memberships(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.deliver_guild_join_intents() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE next_id uuid;
BEGIN
 SELECT p.id INTO next_id FROM public.profiles p WHERE p.ff_uid=NEW.captain_id AND p.ff_guild_id=NEW.guild_id AND p.ff_checked_at IS NOT NULL AND NOT p.banned ORDER BY p.id LIMIT 1;
 IF NEW.leader_id IS DISTINCT FROM coalesce(next_id,NEW.leader_id) OR NEW.captain_match IS DISTINCT FROM (next_id IS NOT NULL) THEN
  UPDATE public.clans SET leader_id=coalesce(next_id,NEW.leader_id),captain_match=(next_id IS NOT NULL) WHERE id=NEW.id;
 END IF;
 PERFORM public.reconcile_game_memberships(NULL);
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS deliver_guild_requests ON public.clans;
CREATE TRIGGER deliver_guild_requests AFTER INSERT OR UPDATE OF guild_id,captain_id,status ON public.clans FOR EACH ROW EXECUTE FUNCTION public.deliver_guild_join_intents();

CREATE FUNCTION public.reconcile_profile_game_clan() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 PERFORM public.reconcile_game_memberships(NEW.id);
 UPDATE public.clans c SET leader_id=NEW.id,captain_match=true WHERE c.captain_id=NEW.ff_uid AND c.guild_id=NEW.ff_guild_id AND NOT NEW.banned AND NEW.ff_checked_at IS NOT NULL AND (c.leader_id<>NEW.id OR c.captain_match IS DISTINCT FROM true);
 UPDATE public.clans c SET captain_match=false WHERE c.leader_id=NEW.id AND (NEW.banned OR c.captain_id IS DISTINCT FROM NEW.ff_uid OR c.guild_id IS DISTINCT FROM NEW.ff_guild_id) AND c.captain_match IS DISTINCT FROM false;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.reconcile_profile_game_clan() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER reconcile_profile_game_clan AFTER INSERT OR UPDATE OF ff_uid,ff_guild_id,ff_status,ff_checked_at,banned ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.reconcile_profile_game_clan();

CREATE OR REPLACE FUNCTION public.sync_verified_captain(_clan uuid,_captain text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF _captain IS NULL OR _captain !~ '^[0-9]{5,}$' THEN RETURN false; END IF;
 UPDATE public.clans SET captain_id=_captain WHERE id=_clan;
 RETURN EXISTS(SELECT 1 FROM public.clans WHERE id=_clan AND captain_match=true);
END $$;
REVOKE ALL ON FUNCTION public.sync_verified_captain(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sync_verified_captain(uuid,text) TO service_role;

CREATE FUNCTION public.claim_game_affiliations(_user uuid DEFAULT NULL,_limit integer DEFAULT 6,_force boolean DEFAULT false) RETURNS SETOF public.profiles LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 RETURN QUERY WITH candidates AS (
  SELECT p.id FROM public.profiles p WHERE p.ff_uid IS NOT NULL AND NOT p.banned AND (_user IS NULL OR p.id=_user)
   AND (coalesce(p.ff_sync_after,p.ff_checked_at+interval '5 minutes','-infinity'::timestamptz)<=now() OR (_force AND _user IS NOT NULL AND coalesce(p.ff_sync_after,'-infinity'::timestamptz)<=now()+interval '4 minutes 30 seconds'))
  ORDER BY p.ff_checked_at NULLS FIRST,p.id LIMIT least(6,greatest(1,_limit)) FOR UPDATE SKIP LOCKED
 ) UPDATE public.profiles p SET ff_sync_after=now()+interval '5 minutes' FROM candidates c WHERE p.id=c.id RETURNING p.*;
END $$;
REVOKE ALL ON FUNCTION public.claim_game_affiliations(uuid,integer,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_game_affiliations(uuid,integer,boolean) TO service_role;

CREATE FUNCTION public.save_verified_game_account(_user uuid,_uid text,_nickname text,_level integer,_guild_id text,_guild jsonb,_checked_at timestamptz) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE p public.profiles;
BEGIN
 SELECT * INTO p FROM public.profiles WHERE id=_user FOR UPDATE;
 IF p.id IS NULL OR p.ff_uid IS DISTINCT FROM _uid OR p.banned OR (p.ff_checked_at IS NOT NULL AND p.ff_checked_at>_checked_at) THEN RETURN false; END IF;
 IF _guild IS NOT NULL AND _guild->>'id' IS DISTINCT FROM _guild_id THEN RAISE EXCEPTION 'guild_identity_mismatch'; END IF;
 UPDATE public.profiles SET ff_nickname=_nickname,ff_level=_level,ff_guild_id=_guild_id,ff_clan_data=_guild,ff_status='verified',ff_checked_at=_checked_at,ff_sync_after=greatest(coalesce(ff_sync_after,'-infinity'::timestamptz),now()+interval '5 minutes') WHERE id=_user;
 IF _guild IS NOT NULL THEN
  UPDATE public.clans SET name=coalesce(_guild->>'name',name),level=coalesce((_guild->>'level')::integer,level),member_num=coalesce((_guild->>'memberNum')::integer,member_num),capacity=coalesce((_guild->>'capacity')::integer,capacity),captain_id=coalesce(_guild->>'captainId',captain_id),api_status='verified',api_checked_at=_checked_at WHERE guild_id=_guild_id AND (api_checked_at IS NULL OR api_checked_at<=_checked_at);
 END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.save_verified_game_account(uuid,text,text,integer,text,jsonb,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.save_verified_game_account(uuid,text,text,integer,text,jsonb,timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.clan_member_counts() RETURNS TABLE(clan_id uuid,members bigint) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT c.id,count(p.id) FROM public.clans c LEFT JOIN public.clan_members m ON m.clan_id=c.id AND m.status='active' LEFT JOIN public.profiles p ON p.id=m.user_id AND NOT p.banned AND p.ff_guild_id=c.guild_id AND p.ff_checked_at IS NOT NULL WHERE c.status='approved' GROUP BY c.id;
$$;
COMMENT ON TABLE public.guild_join_intents IS 'DEPRECATED: verified game guilds reconcile memberships without requests.';
COMMENT ON TABLE public.clan_join_requests IS 'DEPRECATED: legacy invitation history; new membership follows verified game affiliation.';