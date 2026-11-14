export const gamingGuideKey = (userId: string) => `exg-gaming-skip-guide:${userId}`;
export const gamingGuidePreference = (repeat: boolean) => repeat ? "0" : "1";
export function needsGamingGuide(guided: boolean, skip: boolean, completed: boolean) {
  return guided && !skip && !completed;
}