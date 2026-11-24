CREATE OR REPLACE FUNCTION public.reconcile_game_memberships(_user uuid DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE p record; target uuid; rank text;
BEGIN
 FOR p IN SELECT x.* FROM public.profiles x WHERE (_user IS NULL OR x.id=_user) ORDER BY x.id LOOP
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
CREATE OR REPLACE FUNCTION public.deliver_guild_join_intents() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE next_id uuid; member_id uuid;
BEGIN
 SELECT p.id INTO next_id FROM public.profiles p WHERE p.ff_uid=NEW.captain_id AND p.ff_guild_id=NEW.guild_id AND p.ff_checked_at IS NOT NULL AND NOT p.banned ORDER BY p.id LIMIT 1;
 IF NEW.leader_id IS DISTINCT FROM coalesce(next_id,NEW.leader_id) OR NEW.captain_match IS DISTINCT FROM (next_id IS NOT NULL) THEN
  UPDATE public.clans SET leader_id=coalesce(next_id,NEW.leader_id),captain_match=(next_id IS NOT NULL) WHERE id=NEW.id;
 END IF;
 FOR member_id IN SELECT p.id FROM public.profiles p WHERE p.ff_guild_id=NEW.guild_id OR EXISTS(SELECT 1 FROM public.clan_members m WHERE m.user_id=p.id AND m.clan_id=NEW.id) ORDER BY p.id LOOP
  PERFORM public.reconcile_game_memberships(member_id);
 END LOOP;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.reconcile_profile_game_clan() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 PERFORM c.id FROM public.clans c WHERE c.captain_id=NEW.ff_uid OR c.leader_id=NEW.id ORDER BY c.id FOR UPDATE;
 UPDATE public.clans c SET leader_id=NEW.id,captain_match=true WHERE c.captain_id=NEW.ff_uid AND c.guild_id=NEW.ff_guild_id AND NOT NEW.banned AND NEW.ff_checked_at IS NOT NULL AND (c.leader_id<>NEW.id OR c.captain_match IS DISTINCT FROM true);
 UPDATE public.clans c SET captain_match=false WHERE c.leader_id=NEW.id AND (NEW.banned OR c.captain_id IS DISTINCT FROM NEW.ff_uid OR c.guild_id IS DISTINCT FROM NEW.ff_guild_id) AND c.captain_match IS DISTINCT FROM false;
 PERFORM public.reconcile_game_memberships(NEW.id);
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.save_verified_game_account(_user uuid,_uid text,_nickname text,_level integer,_guild_id text,_guild jsonb,_checked_at timestamptz) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE p public.profiles;
BEGIN
 SELECT * INTO p FROM public.profiles WHERE id=_user FOR UPDATE;
 IF p.id IS NULL OR p.ff_uid IS DISTINCT FROM _uid OR p.banned OR (p.ff_checked_at IS NOT NULL AND p.ff_checked_at>_checked_at) THEN RETURN false; END IF;
 IF _guild IS NOT NULL AND _guild->>'id' IS DISTINCT FROM _guild_id THEN RAISE EXCEPTION 'guild_identity_mismatch'; END IF;
 PERFORM c.id FROM public.clans c WHERE c.guild_id IN (p.ff_guild_id,_guild_id) OR c.leader_id=_user OR c.captain_id=_uid ORDER BY c.id FOR UPDATE;
 UPDATE public.profiles SET ff_nickname=_nickname,ff_level=_level,ff_guild_id=_guild_id,ff_clan_data=_guild,ff_status='verified',ff_checked_at=_checked_at,ff_sync_after=greatest(coalesce(ff_sync_after,'-infinity'::timestamptz),now()+interval '5 minutes') WHERE id=_user;
 IF _guild IS NOT NULL THEN
  UPDATE public.clans SET name=coalesce(_guild->>'name',name),level=coalesce((_guild->>'level')::integer,level),member_num=coalesce((_guild->>'memberNum')::integer,member_num),capacity=coalesce((_guild->>'capacity')::integer,capacity),captain_id=coalesce(_guild->>'captainId',captain_id),api_status='verified',api_checked_at=_checked_at WHERE guild_id=_guild_id AND (api_checked_at IS NULL OR api_checked_at<=_checked_at);
 END IF;
 RETURN true;
END $$;