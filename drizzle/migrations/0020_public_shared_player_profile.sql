CREATE OR REPLACE FUNCTION public.shared_player_profile(_uid text)
RETURNS TABLE(uid text, nickname text, level integer, region text, avatar text, banner text, clan_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
 SELECT p.ff_uid, p.ff_nickname, p.ff_level, p.ff_region, p.avatar_url, p.banner_path,
 (SELECT c.name FROM public.clan_members m JOIN public.clans c ON c.id=m.clan_id WHERE m.user_id=p.id AND m.status='active' AND c.status='approved' LIMIT 1)
 FROM public.profiles p WHERE p.ff_uid=_uid AND _uid ~ '^[0-9]{5,15}$' AND NOT p.banned LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.shared_player_profile(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.shared_player_profile(text) TO anon, authenticated, service_role;