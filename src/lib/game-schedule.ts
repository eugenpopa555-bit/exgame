import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';

export type GameKey = 'diamond-racing' | 'lucky-wheel' | 'piano-tiles' | 'last-zone' | 'russian-draughts' | 'combat-3d' | 'retakes-io' | 'ex-runner' | 'ex-jump' | 'ex-dash' | 'ex-swing' | 'ex-puzzle';
export type GameSchedule = { game: GameKey; enabled: boolean; visible: boolean; mode: 'daily' | 'unlimited'; reward_mode: 'real' | 'test'; always_open: boolean; open_from: string; open_until: string; days: number[] };

export async function saveGameVisibility(game: GameKey, visible: boolean) {
  const { data, error } = await supabase.from('game_schedules')
    .update({ visible, updated_at: new Date().toISOString() })
    .eq('game', game).select('game,visible').single();
  if (error || data?.game !== game || data.visible !== visible) {
    throw new Error('Game visibility was not saved');
  }
  return data;
}

export function useGameSchedules(live = false) {
  const { ready, userId } = useAuth();
  return useQuery({
    queryKey: ['game-schedules', userId],
    enabled: ready && !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from('game_schedules').select('game,enabled,visible,mode,reward_mode,always_open,open_from,open_until,days').order('game');
      if (error) throw error;
      return (data ?? []) as GameSchedule[];
    },
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchInterval: live ? 3000 : 15000,
  });
}

export function isGameVisible(schedules: GameSchedule[] | undefined, game: GameKey): boolean {
  const entry = schedules?.find((s) => s.game === game);
  return entry?.visible === true;
}

export function useGameOpen(game: GameKey) {
  const { ready, userId } = useAuth();
  return useQuery({
    queryKey: ['game-open', game, userId],
    enabled: ready && !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('game_is_open', { _game: game });
      if (error) throw error;
      return data === true;
    },
    refetchInterval: 60_000,
  });
}

export function scheduleLabel(s: GameSchedule | undefined, lang: string) {
  if (!s) return '';
  if (!s.enabled) return lang === 'ru' ? 'Игра закрыта' : 'Jocul este închis';
  if (s.always_open) return lang === 'ru' ? 'Открыто 24/7' : 'Deschis 24/7';
  const names = lang === 'ru' ? ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'] : ['Lu','Ma','Mi','Jo','Vi','Sâ','Du'];
  return `${s.days.map(d => names[d - 1]).join(', ')} · ${s.open_from.slice(0, 5)}–${s.open_until.slice(0, 5)}`;
}
