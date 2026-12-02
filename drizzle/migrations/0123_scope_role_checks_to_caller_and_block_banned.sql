CREATE SCHEMA IF NOT EXISTS app_private;
REVOKE ALL ON SCHEMA app_private FROM PUBLIC;
GRANT USAGE ON SCHEMA app_private TO anon, authenticated, service_role;

-- Unrestricted lookups live outside the Data API; the public functions below only answer about the caller.
CREATE FUNCTION app_private.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = _user_id AND r.role = _role)
     AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = _user_id AND p.banned)
$$;
CREATE FUNCTION app_private.is_clan_leader(_clan uuid, _user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT EXISTS(SELECT 1 FROM public.clans c JOIN public.profiles p ON p.id=c.leader_id WHERE c.id=_clan AND p.id=_user AND c.status='approved' AND NOT p.banned AND c.captain_match=true AND c.captain_id=p.ff_uid AND p.ff_guild_id=c.guild_id AND p.ff_checked_at IS NOT NULL)
$$;
CREATE FUNCTION app_private.is_race_member(_room uuid, _user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT EXISTS (SELECT 1 FROM public.race_room_members m WHERE m.room_id=_room AND m.user_id=_user AND m.status IN ('invited','accepted'))
     AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=_user AND p.banned)
$$;
REVOKE ALL ON FUNCTION app_private.has_role(uuid, public.app_role) FROM PUBLIC;
REVOKE ALL ON FUNCTION app_private.is_clan_leader(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION app_private.is_race_member(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_private.has_role(uuid, public.app_role) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION app_private.is_clan_leader(uuid, uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION app_private.is_race_member(uuid, uuid) TO anon, authenticated, service_role;

-- Client roles may only ask about themselves; trusted database code (running as its owner) and the service role keep full use.
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
  SELECT CASE WHEN current_user IN ('authenticated','anon') AND _user_id IS DISTINCT FROM (SELECT auth.uid()) THEN false
              ELSE app_private.has_role(_user_id, _role) END
$$;
CREATE OR REPLACE FUNCTION public.is_clan_leader(_clan uuid, _user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
  SELECT CASE WHEN current_user IN ('authenticated','anon') AND _user IS DISTINCT FROM (SELECT auth.uid()) THEN false
              ELSE app_private.is_clan_leader(_clan, _user) END
$$;
CREATE OR REPLACE FUNCTION public.is_race_member(_room uuid, _user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
  SELECT CASE WHEN current_user IN ('authenticated','anon') AND _user IS DISTINCT FROM (SELECT auth.uid()) THEN false
              ELSE app_private.is_race_member(_room, _user) END
$$;

CREATE OR REPLACE FUNCTION public.can_chat_race(_room uuid, _user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.race_room_members m
    JOIN public.race_rooms r ON r.id=m.room_id AND r.status<>'closed'
    WHERE m.room_id=_room AND m.user_id=_user AND m.status='accepted'
  ) AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=_user AND p.banned)
$$;

CREATE OR REPLACE FUNCTION public.can_enter_kw(_war uuid, _user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT NOT EXISTS (SELECT 1 FROM public.profiles b WHERE b.id = _user AND b.banned) AND EXISTS (
    SELECT 1 FROM public.clan_wars w WHERE w.id = _war AND (
      public.is_clan_leader(w.from_clan_id, _user)
      OR (w.to_clan_id IS NOT NULL AND public.is_clan_leader(w.to_clan_id, _user))
      OR w.requested_by = _user
      OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = _user AND NOT p.banned AND p.ff_uid IS NOT NULL AND (
          w.roster @> jsonb_build_array(jsonb_build_object('uid', p.ff_uid))
          OR w.to_roster @> jsonb_build_array(jsonb_build_object('uid', p.ff_uid))))
      OR EXISTS (SELECT 1 FROM public.kw_participants k WHERE k.war_id = w.id AND k.user_id = _user AND k.status = 'accepted' AND public.is_active_member(k.clan_id, _user))
    )
  )
$$;