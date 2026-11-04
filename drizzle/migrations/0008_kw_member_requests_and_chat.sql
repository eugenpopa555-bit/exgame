ALTER TABLE public.clan_wars ADD COLUMN IF NOT EXISTS requested_by uuid;
DROP POLICY IF EXISTS "war leaders read" ON public.kw_messages;
CREATE POLICY "war clans read" ON public.kw_messages FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.clan_wars w WHERE w.id = war_id AND (
    public.is_clan_leader(w.from_clan_id, auth.uid()) OR public.is_active_member(w.from_clan_id, auth.uid())
    OR (w.to_clan_id IS NOT NULL AND (public.is_clan_leader(w.to_clan_id, auth.uid()) OR public.is_active_member(w.to_clan_id, auth.uid())))
  ))
);