CREATE FUNCTION public.wallet_players(_query text DEFAULT '', _offset integer DEFAULT 0) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb; term text:=left(trim(coalesce(_query,'')),40); start_at integer:=greatest(coalesce(_offset,0),0);
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 WITH eligible AS (
  SELECT p.id,p.ff_uid,p.ff_nickname,p.ff_level,p.ff_region,p.avatar_url
  FROM public.profiles p WHERE NOT p.banned AND (term='' OR position(lower(term) IN lower(coalesce(p.ff_nickname,'')))>0 OR position(term IN coalesce(p.ff_uid,''))>0)
 ), page AS (
  SELECT * FROM eligible ORDER BY lower(coalesce(ff_nickname,'')),id LIMIT 40 OFFSET start_at
 ), real_prizes AS (
  SELECT p.user_id,p.source_key,p.diamonds FROM public.game_prizes p JOIN page ON page.id=p.user_id
  WHERE p.prize_label IS NULL AND p.game IN('lucky-wheel','diamond-racing')
 ), wins AS (
  SELECT user_id,diamonds FROM real_prizes
  UNION ALL
  SELECT o.user_id,o.diamonds FROM public.game_reward_orders o JOIN page ON page.id=o.user_id
  WHERE NOT EXISTS(SELECT 1 FROM real_prizes p WHERE p.user_id=o.user_id AND p.source_key=o.source_id)
 ), totals AS (SELECT user_id,sum(diamonds)::bigint AS total FROM wins GROUP BY user_id)
 SELECT jsonb_build_object(
  'total',(SELECT count(*) FROM eligible),
  'players',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'uid',p.ff_uid,'nickname',p.ff_nickname,'level',p.ff_level,'region',p.ff_region,'avatar',p.avatar_url,'totalWon',coalesce(t.total,0)) ORDER BY lower(coalesce(p.ff_nickname,'')),p.id) FROM page p LEFT JOIN totals t ON t.user_id=p.id),'[]'::jsonb),
  'nextOffset',CASE WHEN start_at+40<(SELECT count(*) FROM eligible) THEN start_at+40 ELSE NULL END
 ) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.wallet_players(text,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.wallet_players(text,integer) TO authenticated;