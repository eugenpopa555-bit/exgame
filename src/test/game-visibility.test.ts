import { describe, expect, it } from 'vitest';
import { isGameVisible, type GameSchedule } from '@/lib/game-schedule';

const makeSchedule = (game: GameSchedule['game'], visible: boolean): GameSchedule => ({
  game,
  enabled: true,
  visible,
  mode: 'unlimited',
  reward_mode: 'test',
  always_open: true,
  open_from: '00:00',
  open_until: '23:59',
  days: [1, 2, 3, 4, 5, 6, 7],
});

describe('Admin game visibility', () => {
  it('hides a game when visible is false and keeps other games visible', () => {
    const schedules = [
      makeSchedule('lucky-wheel', true),
      makeSchedule('last-zone', false),
    ];
    expect(isGameVisible(schedules, 'last-zone')).toBe(false);
    expect(isGameVisible(schedules, 'lucky-wheel')).toBe(true);
    expect(isGameVisible(schedules, 'piano-tiles')).toBe(true);
  });
});