import { expect, it } from 'vitest';
import { ACTIVITY_FLAME_DELAY, activityJourneyGuideKey, activitySwipePage } from '@/lib/activity-journey';
it('opens the flame after exactly two seconds', () => { expect(ACTIVITY_FLAME_DELAY).toBe(2000); });
it('left swipe opens flame and right swipe returns to calendar', () => {
  expect(activitySwipePage(0, -80, 5)).toBe(1);
  expect(activitySwipePage(1, 80, 5)).toBe(0);
});
it('calendar scrolling and small taps do not change page', () => {
  expect(activitySwipePage(0, -80, 120)).toBe(0);
  expect(activitySwipePage(1, 15, 3)).toBe(1);
});
it('remembers the swipe guide separately for each player', () => {
  localStorage.setItem(activityJourneyGuideKey('player-a'), 'done');
  expect(localStorage.getItem(activityJourneyGuideKey('player-a'))).toBe('done');
  expect(localStorage.getItem(activityJourneyGuideKey('player-b'))).toBeNull();
});