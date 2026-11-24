import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useAuth } from './auth';
import { myDraughts } from './draughts.functions';
import { isGameVisible, useGameSchedules } from './game-schedule';

export function useDraughtsRooms() {
  const { userId, ready } = useAuth();
  const read = useServerFn(myDraughts);
  const schedules = useGameSchedules();
  return useQuery({
    queryKey: ['my-draughts', userId],
    queryFn: () => read(),
    enabled: ready && !!userId && isGameVisible(schedules.data, 'russian-draughts'),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchInterval: 15000,
    retry: 1,
  });
}