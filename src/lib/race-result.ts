export function raceImageName(value: string) {
  return value.replace(/[✰✯★☆]/g, '*').replace(/[\u3164\u2800]/g, ' ').trim();
}

export type RaceResultPlayer = {
  user_id: string;
  nickname: string;
  avatar: string | null;
  finished: boolean;
};

/** Read only the bounded public identity snapshot needed for the Telegram result card. */
export function raceResultPlayers(value: unknown): RaceResultPlayer[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 6).flatMap(item => {
    if (!item || typeof item !== 'object') return [];
    const p = item as Record<string, unknown>;
    if (typeof p['user_id'] !== 'string' || !/^[0-9a-f-]{36}$/i.test(p['user_id'])) return [];
    return [{
      user_id: p['user_id'],
      nickname: typeof p['nickname'] === 'string' && p['nickname'].trim() ? p['nickname'].trim().slice(0, 40) : 'Jucător',
      avatar: typeof p['avatar'] === 'string' ? p['avatar'] : null,
      finished: p['finished'] === true,
    }];
  });
}
