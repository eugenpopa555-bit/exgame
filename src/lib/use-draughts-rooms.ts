import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useRouterState } from '@tanstack/react-router';
import { useAuth } from './auth';
import { myDraughts } from './draughts.functions';
import { isGameVisible, useGameSchedules } from './game-schedule';

export function useDraughtsRooms() {
  const { userId, ready } = useAuth();
  const read = useServerFn(myDraughts);
  const schedules = useGameSchedules();
  const inGames = useRouterState({ select: state => state.location.pathname.startsWith('/gaming') });
  return useQuery({
    queryKey: ['my-draughts', userId],
    queryFn: () => read(),
    enabled: ready && !!userId && isGameVisible(schedules.data, 'russian-draughts'),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    // Fast only where invitations are expected or a room is live; elsewhere a slow check
    // plus the notification signal keeps every signed-in player from asking every 5 s.
    refetchInterval: query => inGames || query.state.data?.some(row => {
      const status = row.draughts_rooms?.status;
      return status === 'waiting' || status === 'playing';
    }) ? 5000 : 15_000,
    retry: 1,
  });
}