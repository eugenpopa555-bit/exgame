import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export type GameKey = 'diamond-racing' | 'lucky-wheel' | 'piano-tiles' | 'last-zone' | 'russian-draughts';
export type GameSchedule = { game: GameKey; enabled: boolean; visible: boolean; mode: 'daily' | 'unlimited'; reward_mode: 'real' | 'test'; always_open: boolean; open_from: string; open_until: string; days: number[] };

export function useGameSchedules() {
  return useQuery({
    queryKey: ['game-schedules'],
    queryFn: async () => {
      const { data, error } = await supabase.from('game_schedules').select('game,enabled,visible,mode,reward_mode,always_open,open_from,open_until,days').order('game');
      if (error) throw error;
      return (data ?? []) as GameSchedule[];
    },
    refetchInterval: 15000,
  });
}

export function isGameVisible(schedules: GameSchedule[] | undefined, game: GameKey): boolean {
  const entry = schedules?.find((s) => s.game === game);
  return entry ? entry.visible !== false : true;
}

export function useGameOpen(game: GameKey) {
  return useQuery({
    queryKey: ['game-open', game],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('game_is_open', { _game: game });
      if (error) return true;
      return data !== false;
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
