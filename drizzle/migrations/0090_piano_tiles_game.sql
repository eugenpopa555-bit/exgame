ALTER TABLE public.game_schedules DROP CONSTRAINT IF EXISTS game_schedules_game_check;
ALTER TABLE public.game_schedules ADD CONSTRAINT game_schedules_game_check CHECK (game = ANY (ARRAY['diamond-racing'::text, 'lucky-wheel'::text, 'piano-tiles'::text]));

ALTER TABLE public.game_plays DROP CONSTRAINT IF EXISTS game_plays_game_id_check;
ALTER TABLE public.game_plays ADD CONSTRAINT game_plays_game_id_check CHECK (game_id = ANY (ARRAY['lucky-wheel'::text, 'diamond-racing'::text, 'piano-tiles'::text]));

ALTER TABLE public.game_prizes DROP CONSTRAINT IF EXISTS game_prizes_game_check;
ALTER TABLE public.game_prizes ADD CONSTRAINT game_prizes_game_check CHECK (game = ANY (ARRAY['lucky-wheel'::text, 'diamond-racing'::text, 'piano-tiles'::text]));

ALTER TABLE public.game_prizes ADD COLUMN IF NOT EXISTS prize_label text;

INSERT INTO public.game_schedules (game, enabled, mode, reward_mode, always_open, open_from, open_until, days)
VALUES ('piano-tiles', true, 'unlimited', 'real', true, '00:00', '23:59', ARRAY[1,2,3,4,5,6,7])
ON CONFLICT (game) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.piano_attempts (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  last_started_at timestamptz NOT NULL DEFAULT now(),
  real_prizes boolean NOT NULL DEFAULT false
);

GRANT SELECT ON public.piano_attempts TO authenticated;
GRANT ALL ON public.piano_attempts TO service_role;

ALTER TABLE public.piano_attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own piano attempts"
ON public.piano_attempts
FOR SELECT
TO authenticated
USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.start_piano_attempt()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  u uuid := auth.uid();
  sched record;
  prev_started timestamptz;
  is_real boolean;
BEGIN
  IF u IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'auth');
  END IF;

  SELECT * INTO sched FROM public.game_schedules WHERE game = 'piano-tiles' FOR SHARE;
  IF NOT FOUND OR NOT sched.enabled OR NOT public.game_is_open('piano-tiles') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'closed');
  END IF;

  is_real := (sched.reward_mode = 'real');

  SELECT last_started_at INTO prev_started FROM public.piano_attempts WHERE user_id = u FOR UPDATE;
  IF FOUND AND sched.mode = 'daily' AND prev_started > now() - interval '24 hours' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'daily', 'rewardMode', sched.reward_mode);
  END IF;

  INSERT INTO public.piano_attempts(user_id, last_started_at, real_prizes)
  VALUES (u, now(), is_real)
  ON CONFLICT (user_id) DO UPDATE
    SET last_started_at = now(),
        real_prizes = EXCLUDED.real_prizes;

  RETURN jsonb_build_object('ok', true, 'rewardMode', sched.reward_mode);
END;
$$;

REVOKE ALL ON FUNCTION public.start_piano_attempt() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_piano_attempt() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.report_piano_voucher(_crowns integer, _score integer, _song_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  u uuid := auth.uid();
  attempt_real boolean;
  recent_win boolean;
BEGIN
  IF u IS NULL THEN
    RETURN jsonb_build_object('recorded', false, 'reason', 'auth');
  END IF;

  IF _crowns IS NULL OR _crowns < 3 OR _score IS NULL OR _score < 40 THEN
    RETURN jsonb_build_object('recorded', false, 'reason', 'incomplete');
  END IF;

  IF NOT public.game_has_real_prizes('piano-tiles') THEN
    RETURN jsonb_build_object('recorded', false, 'test', true);
  END IF;

  SELECT real_prizes INTO attempt_real FROM public.piano_attempts WHERE user_id = u;
  IF COALESCE(attempt_real, false) = false THEN
    RETURN jsonb_build_object('recorded', false, 'test', true);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = u AND ff_uid IS NOT NULL AND NOT banned) THEN
    RETURN jsonb_build_object('recorded', false, 'reason', 'profile');
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.game_prizes
    WHERE user_id = u AND game = 'piano-tiles' AND created_at > now() - interval '7 days'
  ) INTO recent_win;

  IF recent_win THEN
    RETURN jsonb_build_object('recorded', false, 'alreadyWon', true);
  END IF;

  INSERT INTO public.game_prizes(user_id, game, diamonds, prize_label, status)
  VALUES (u, 'piano-tiles', 450, 'Voucher săptămânal', 'pending');

  RETURN jsonb_build_object('recorded', true, 'test', false, 'prize', 'Voucher săptămânal');
END;
$$;

REVOKE ALL ON FUNCTION public.report_piano_voucher(integer, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_piano_voucher(integer, integer, text) TO authenticated, service_role;