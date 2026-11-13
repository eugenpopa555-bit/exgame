export const gamingGuideKey = (userId: string) => `exg-gaming-skip-guide:${userId}`;
export function needsGamingGuide(guided: boolean, skip: boolean, completed: boolean) {
  return guided && !skip && !completed;
}