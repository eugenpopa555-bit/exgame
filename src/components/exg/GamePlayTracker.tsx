import { useEffect } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useAuth } from '@/lib/auth';
import { recordGamePlay } from '@/lib/game-plays.functions';

/** Mount inside a game screen: counts the player for this game; friends hear once a day that they entered Gaming. */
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
