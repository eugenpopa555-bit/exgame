export const REAL_WHEEL_PRIZES = [110, 0, 572, 0, 1166, 0, 2398, 0] as const;
export const DIAMOND_WINNER_PRIZE = 110;
export const GAME_REWARD_DAILY_LIMIT_USD = 10;
export function rewardProduct(region: string, diamonds: number) {
  const normalized = region.toLowerCase();
  // No silent cross-region substitution; provider coverage is verified per region.
  if (!['cis', 'ru'].includes(normalized)) return null;
  if (![110, 572, 1166, 2398].includes(diamonds)) return null;
  return `free-fire:diamonds-cis:${diamonds}`;
}
export function canReserveReward(spent: number, price: number, limit = GAME_REWARD_DAILY_LIMIT_USD) {
  return Number.isFinite(spent) && Number.isFinite(price) && spent >= 0 && price > 0 && limit > 0 && limit <= 10 && spent + price <= limit;
}