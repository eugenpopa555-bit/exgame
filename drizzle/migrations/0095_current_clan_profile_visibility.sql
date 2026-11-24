CREATE OR REPLACE FUNCTION public.can_see_profile(_viewer uuid, _target uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT _viewer=_target OR public.has_role(_viewer,'superadmin') OR EXISTS(
  SELECT 1 FROM public.clan_members t WHERE t.user_id=_target AND t.status='active' AND public.is_active_member(t.clan_id,_target) AND (public.is_active_member(t.clan_id,_viewer) OR public.is_clan_leader(t.clan_id,_viewer))
 );
$$;
ALTER POLICY "leader sees own clan" ON public.clans USING (leader_id=auth.uid() AND captain_match=true);