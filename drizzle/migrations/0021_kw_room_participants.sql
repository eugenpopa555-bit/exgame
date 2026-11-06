CREATE TABLE public.kw_participants (
  war_id uuid NOT NULL REFERENCES public.clan_wars(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  clan_id uuid NOT NULL REFERENCES public.clans(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'spectator' CHECK (role IN ('player','spectator')),
  status text NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','accepted','declined')),
  invited_by uuid NOT NULL,
  nickname text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (war_id, user_id)
);
GRANT SELECT ON public.kw_participants TO authenticated;
GRANT ALL ON public.kw_participants TO service_role;
ALTER TABLE public.kw_participants ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.can_enter_kw(_war uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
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
REVOKE EXECUTE ON FUNCTION public.can_enter_kw(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_enter_kw(uuid, uuid) TO authenticated, service_role;

CREATE POLICY "own invites" ON public.kw_participants FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "room participants" ON public.kw_participants FOR SELECT TO authenticated USING (public.can_enter_kw(war_id, auth.uid()));

DROP POLICY IF EXISTS "war clans read" ON public.kw_messages;
CREATE POLICY "room members read" ON public.kw_messages FOR SELECT TO authenticated USING (public.can_enter_kw(war_id, auth.uid()));

ALTER PUBLICATION supabase_realtime ADD TABLE public.kw_participants;