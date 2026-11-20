CREATE OR REPLACE FUNCTION public.clan_member_counts()
RETURNS TABLE(clan_id uuid, members bigint)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT m.clan_id, count(*) FROM public.clan_members m
  JOIN public.clans c ON c.id = m.clan_id
  LEFT JOIN public.profiles p ON p.id = m.user_id
  WHERE m.status = 'active' AND c.status = 'approved'
    AND NOT (p.ff_status = 'verified' AND p.ff_guild_id IS DISTINCT FROM c.guild_id)
  GROUP BY m.clan_id
$function$;