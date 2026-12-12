-- Owner decision 2026-12-12: every game diamond goes to the wallet only; the direct supplier delivery is retired.
DROP TRIGGER IF EXISTS enqueue_real_wheel_reward ON public.lucky_wheel_spins;
COMMENT ON TABLE public.game_reward_orders IS 'DEPRECATED: direct supplier delivery retired; game diamonds are credited to prize_wallets only';
COMMENT ON TABLE public.game_reward_controls IS 'DEPRECATED: direct supplier delivery retired; game diamonds are credited to prize_wallets only';