ALTER TABLE public.game_schedules
  DROP CONSTRAINT IF EXISTS game_schedules_game_check;

ALTER TABLE public.game_schedules
  ADD CONSTRAINT game_schedules_game_check
  CHECK (game IN ('diamond-racing', 'lucky-wheel', 'piano-tiles', 'last-zone'));

ALTER TABLE public.game_schedules
  ADD COLUMN IF NOT EXISTS visible boolean NOT NULL DEFAULT true;

INSERT INTO public.game_schedules (game, enabled, visible, mode, reward_mode, always_open, open_from, open_until, days)
VALUES ('last-zone', true, true, 'unlimited', 'test', true, '00:00', '23:59', ARRAY[1,2,3,4,5,6,7])
ON CONFLICT (game) DO NOTHING;