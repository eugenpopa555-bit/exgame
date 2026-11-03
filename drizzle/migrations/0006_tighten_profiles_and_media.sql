CREATE OR REPLACE FUNCTION public.can_see_profile(_viewer uuid, _target uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _viewer = _target
    OR public.has_role(_viewer, 'superadmin')
    OR EXISTS (
      SELECT 1 FROM public.clan_members t
      WHERE t.user_id = _target AND t.status IN ('active','pending')
        AND (public.is_active_member(t.clan_id, _viewer) OR public.is_clan_leader(t.clan_id, _viewer))
    )
    OR EXISTS (
      SELECT 1 FROM public.clan_join_requests r
      WHERE r.user_id = _target AND r.status = 'pending' AND public.is_clan_leader(r.clan_id, _viewer)
    );
$$;
REVOKE EXECUTE ON FUNCTION public.can_see_profile(uuid, uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.can_see_profile(uuid, uuid) TO authenticated;

DROP POLICY IF EXISTS "profiles readable by signed in" ON public.profiles;
CREATE POLICY "profiles visible to self clanmates admin" ON public.profiles
  FOR SELECT TO authenticated USING (public.can_see_profile(auth.uid(), id));

DROP POLICY IF EXISTS "avatar read" ON storage.objects;
CREATE POLICY "avatar read own" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "logo read" ON storage.objects;
CREATE POLICY "logo read leader" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'clan-logos' AND public.is_clan_leader(((storage.foldername(name))[1])::uuid, auth.uid()));

DROP POLICY IF EXISTS "site media read" ON storage.objects;
CREATE POLICY "site media admin read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'site-media' AND public.has_role(auth.uid(), 'superadmin'));