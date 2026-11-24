export const walletGuideKey = (userId: string) => `exg-wallet-guide:${userId}`;

export function needsWalletGuide(saved: string | null): boolean {
  return saved !== 'hidden';
}

export function acknowledgeWalletGuide(storage: Pick<Storage, 'setItem'>, userId: string) {
  storage.setItem(walletGuideKey(userId), 'hidden');
}