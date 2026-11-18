export const ACTIVITY_FLAME_DELAY = 2000;
export const activityJourneyGuideKey = (userId: string) => `ex-activity-swipe-guide:${userId}`;
export function activitySwipePage(page: number, dx: number, dy: number): number {
  if (Math.abs(dx) < 55 || Math.abs(dx) <= Math.abs(dy) * 1.25) return page;
  return dx < 0 ? 1 : 0;
}