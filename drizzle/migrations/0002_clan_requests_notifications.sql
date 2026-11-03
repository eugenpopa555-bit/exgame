CREATE UNIQUE INDEX IF NOT EXISTS profiles_ff_uid_unique ON public.profiles(ff_uid) WHERE ff_uid IS NOT NULL;

CREATE TABLE public.clan_join_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clan_id uuid NOT NULL REFERENCES public.clans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  invited_by uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz
);
CREATE UNIQUE INDEX one_pending_request ON public.clan_join_requests(clan_id, user_id) WHERE status = 'pending';
GRANT SELECT ON public.clan_join_requests TO authenticated;
GRANT ALL ON public.clan_join_requests TO service_role;
ALTER TABLE public.clan_join_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "target or leader reads" ON public.clan_join_requests FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_clan_leader(clan_id, auth.uid()));

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  type text NOT NULL,
  clan_id uuid REFERENCES public.clans(id) ON DELETE CASCADE,
  request_id uuid REFERENCES public.clan_join_requests(id) ON DELETE CASCADE,
  actor_name text,
  clan_name text,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON public.notifications(user_id, created_at DESC);
GRANT SELECT ON public.notifications TO authenticated;
GRANT UPDATE (read) ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own notifications" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "mark own read" ON public.notifications FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

CREATE OR REPLACE FUNCTION public.clan_member_counts()
RETURNS TABLE(clan_id uuid, members bigint) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT m.clan_id, count(*) FROM public.clan_members m JOIN public.clans c ON c.id = m.clan_id
  WHERE m.status = 'active' AND c.status = 'approved' GROUP BY m.clan_id
$$;
GRANT EXECUTE ON FUNCTION public.clan_member_counts() TO anon, authenticated;