import { useEffect } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useAuth } from '@/lib/auth';
import { recordGamePlay } from '@/lib/game-plays.functions';

/** Mount inside a game screen: tells other players this game is being played. */
export function GamePlayTracker({ game }: { game: 'lucky-wheel' | 'diamond-racing' }) {
  const { userId } = useAuth();
  const record = useServerFn(recordGamePlay);
  const uid = userId;
  useEffect(() => {
    if (!uid) return;
    record({ data: { game } }).catch(() => {});
  }, [uid, game, record]);
  return null;
}
