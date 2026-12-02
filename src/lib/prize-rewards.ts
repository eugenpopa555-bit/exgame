import type { QueryClient } from '@tanstack/react-query';

export type PrizeSource = 'game' | 'activity';
export type WalletReward = { id: string; source: PrizeSource; diamonds: number };
export const PRIZE_WALLET_OPEN = 'exg:open-prize-wallet';
export type WalletOpenRequest = { reward?: WalletReward; withdrawTrigger: boolean; guided: boolean };

export async function refreshPrizeQueries(client: QueryClient, userId: string | null) {
  await Promise.all([
    client.invalidateQueries({ queryKey: ['prize-wallet', userId] }),
    client.invalidateQueries({ queryKey: ['prize-autobank', userId] }),
    client.invalidateQueries({ queryKey: ['activity', userId] }),
    client.invalidateQueries({ queryKey: ['wallet-players'] }),
    client.invalidateQueries({ queryKey: ['admin-activity'] }),
    client.invalidateQueries({ queryKey: ['admin-game-prizes'] }),
  ]);
}