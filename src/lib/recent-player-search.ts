const MAX_RECENT_IDS = 8;

export const recentPlayerSearchKey = (userId: string) => `exg:recent-player-ids:${userId}`;

export function recentPlayerIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is string => typeof id === "string" && /^\d{2,20}$/.test(id)))].slice(0, MAX_RECENT_IDS);
}

export function rememberPlayerId(ids: string[], query: string): string[] {
  const id = query.trim();
  if (!/^\d{2,20}$/.test(id)) return ids;
  return recentPlayerIds([id, ...ids]);
}

export function readRecentPlayerIds(userId: string): string[] {
  try {
    return recentPlayerIds(JSON.parse(localStorage.getItem(recentPlayerSearchKey(userId)) ?? "[]"));
  } catch {
    return [];
  }
}

export function saveRecentPlayerIds(userId: string, ids: string[]): void {
  try {
    localStorage.setItem(recentPlayerSearchKey(userId), JSON.stringify(recentPlayerIds(ids)));
  } catch { /* Search remains available when browser storage is blocked. */ }
}