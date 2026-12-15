-- The dressed flame is a still picture; the player picks which pose it holds.
ALTER TABLE public.flame_wardrobes ADD COLUMN pose text NOT NULL DEFAULT 'hello' CHECK (pose IN ('hello', 'hips', 'diamond', 'lean'));

CREATE FUNCTION public.flame_pose_set(_pose text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid();
BEGIN
 IF me IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 IF _pose IS NULL OR _pose NOT IN ('hello', 'hips', 'diamond', 'lean') THEN RAISE EXCEPTION 'Unknown pose'; END IF;
 UPDATE public.flame_wardrobes SET pose = _pose, updated_at = now() WHERE user_id = me;
 IF NOT FOUND THEN RAISE EXCEPTION 'No wardrobe'; END IF;
 RETURN _pose;
END $$;
REVOKE EXECUTE ON FUNCTION public.flame_pose_set(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.flame_pose_set(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.outfit_spin_status() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); s public.outfit_spin_settings; today date := (now() AT TIME ZONE 'Europe/Chisinau')::date; w public.flame_wardrobes;
BEGIN
 IF me IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 SELECT * INTO s FROM public.outfit_spin_settings WHERE id = 1;
 SELECT * INTO w FROM public.flame_wardrobes WHERE user_id = me;
 RETURN jsonb_build_object(
  'enabled', coalesce(s.enabled, false),
  -- A waiting one-off reopens the wheel even after today's free spin.
  'freeDone', EXISTS (SELECT 1 FROM public.outfit_spins o WHERE o.user_id = me AND o.day = today AND o.kind = 'free')
   AND NOT EXISTS (SELECT 1 FROM public.outfit_spin_planned p WHERE p.user_id = me),
  'paid', (SELECT count(*) FROM public.outfit_spins o WHERE o.user_id = me AND o.day = today AND o.kind = 'paid'),
  'costs', jsonb_build_array(coalesce(s.cost_second, 10), coalesce(s.cost_third, 100)),
  'balance', coalesce((SELECT balance FROM public.prize_wallets WHERE user_id = me), 0),
  'owned', to_jsonb(coalesce(w.owned, '{}'::text[])),
  'worn', to_jsonb(coalesce(w.worn, '{}'::text[])),
  'pose', coalesce(w.pose, 'hello'));
END $$;
