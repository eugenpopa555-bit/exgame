import { expect, it } from 'vitest';
import { promotedGame } from '@/lib/gaming-alerts';

it.each([
  ['games/piano-tiles.png','piano-tiles'],
  ['games/lucky-wheel.png','lucky-wheel'],
  ['games/diamond-racing.jpg','diamond-racing'],
])('participation promotion %s rechecks the corresponding game', (path, game) => {
  expect(promotedGame(path, null)).toBe(game);
});

it('general reminders require at least one visible game', () => {
  expect(promotedGame(null, 'https://exgame.app/gaming-notifications/morning.jpg')).toBe('any');
});

it('already-earned prizes, finished races and unrelated announcements are not suppressed', () => {
  expect(promotedGame('https://exgame.app/api/public/prize-image/11111111-1111-4111-8111-111111111111', null)).toBeNull();
  expect(promotedGame('https://exgame.app/api/public/race-result-image/11111111-1111-4111-8111-111111111111', null)).toBeNull();
  expect(promotedGame('announcements/photo.jpg', null)).toBeNull();
});