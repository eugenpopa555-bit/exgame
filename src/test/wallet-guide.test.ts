import { describe, expect, it } from 'vitest';
import { acknowledgeWalletGuide, needsWalletGuide, walletGuideKey } from '@/lib/wallet-guide';

describe('wallet guidance acknowledgement', () => {
  it('automatically opens on first visit before acknowledgement', () => {
    expect(needsWalletGuide(null)).toBe(true);
  });
  it('never automatically repeats after Am înțeles, including after reload', () => {
    const values = new Map<string, string>();
    acknowledgeWalletGuide({ setItem: (key, value) => values.set(key, value) }, 'player-a');
    expect(values.get(walletGuideKey('player-a'))).toBe('hidden');
    expect(needsWalletGuide(values.get(walletGuideKey('player-a')) ?? null)).toBe(false);
  });
  it('does not acknowledge the guide for another player', () => {
    const values = new Map<string, string>();
    acknowledgeWalletGuide({ setItem: (key, value) => values.set(key, value) }, 'player-a');
    expect(needsWalletGuide(values.get(walletGuideKey('player-b')) ?? null)).toBe(true);
  });
  it('converts the old repeat choice into permanent dismissal when acknowledged', () => {
    const values = new Map([[walletGuideKey('player-a'), 'repeat']]);
    acknowledgeWalletGuide({ setItem: (key, value) => values.set(key, value) }, 'player-a');
    expect(needsWalletGuide(values.get(walletGuideKey('player-a')) ?? null)).toBe(false);
  });
});