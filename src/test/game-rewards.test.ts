import { describe, expect, it } from 'vitest';
import { REAL_WHEEL_PRIZES, DIAMOND_WINNER_PRIZE, GAME_REWARD_DAILY_LIMIT_USD, rewardProduct, canReserveReward } from '@/lib/game-rewards';
describe('owner-funded real game reward rules', () => {
  it('uses the explicitly approved CIS wheel packages', () => expect(REAL_WHEEL_PRIZES).toEqual([110,0,572,0,1166,0,2398,0]));
  it('awards 110 to the DIAMOND winner', () => expect(DIAMOND_WINNER_PRIZE).toBe(110));
  it('caps total daily supplier spending at ten USD', () => {
    expect(GAME_REWARD_DAILY_LIMIT_USD).toBe(10);
    expect(canReserveReward(9, 1)).toBe(true);
    expect(canReserveReward(9, 1.01)).toBe(false);
    expect(canReserveReward(0, 11, 20)).toBe(false);
  });
  it('never substitutes an unsupported region or prize', () => {
    expect(rewardProduct('CIS', 110)).toBe('free-fire:diamonds-cis:110');
    expect(rewardProduct('ID', 110)).toBeNull();
    expect(rewardProduct('CIS', 100)).toBeNull();
  });
});