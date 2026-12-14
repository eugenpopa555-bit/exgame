/** Daily missions: two Free Fire ones (verified game statistics) and two EX GAME ones that change every day. Pure rules, no server imports. */
export type MissionGroup = 'ff' | 'ex';
export type FfMissionKind = 'kills' | 'games';
export type ExMissionKind = 'videos' | 'stories' | 'likes' | 'friends' | 'comments' | 'follows';
export type MissionKind = FfMissionKind | ExMissionKind;
export type MissionPlan = { kind: MissionKind; target: number };
/** `progress` is null while the game statistics cannot be read; it is never guessed. */
export type Mission = MissionPlan & { progress: number | null };
export type MissionsStatus = {
  day: string;
  ff: { missions: Mission[]; claimed: boolean };
  ex: { missions: Mission[]; claimed: boolean };
  coins: Record<MissionGroup, number>;
};

/** Coins paid once a day for each finished group. */
export const MISSION_COINS: Record<MissionGroup, number> = { ff: 50, ex: 20 };
export const FF_MISSIONS: readonly MissionPlan[] = [{ kind: 'kills', target: 10 }, { kind: 'games', target: 5 }];

/** A new pair every day, repeating after a week. */
const EX_ROTATION: readonly (readonly [MissionPlan, MissionPlan])[] = [
  [{ kind: 'videos', target: 3 }, { kind: 'friends', target: 5 }],
  [{ kind: 'stories', target: 1 }, { kind: 'likes', target: 4 }],
  [{ kind: 'likes', target: 10 }, { kind: 'videos', target: 1 }],
  [{ kind: 'stories', target: 2 }, { kind: 'comments', target: 3 }],
  [{ kind: 'friends', target: 3 }, { kind: 'likes', target: 6 }],
  [{ kind: 'videos', target: 2 }, { kind: 'follows', target: 3 }],
  [{ kind: 'likes', target: 8 }, { kind: 'stories', target: 1 }],
];

/** The app missions of a calendar day written as YYYY-MM-DD. */
export function exMissionsFor(day: string): readonly MissionPlan[] {
  const [y, m, d] = day.split('-').map(Number);
  const stamp = Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  const index = Number.isFinite(stamp) ? Math.floor(stamp / 86_400_000) : 0;
  return EX_ROTATION[((index % EX_ROTATION.length) + EX_ROTATION.length) % EX_ROTATION.length] ?? EX_ROTATION[0]!;
}

/** Kills or matches made since the day's first reading; unknown while either reading is missing. */
export function ffProgress(base: number | null | undefined, now: number | null | undefined): number | null {
  if (base === null || base === undefined || now === null || now === undefined) return null;
  return Math.max(0, now - base);
}

export const missionDone = (mission: Mission): boolean => mission.progress !== null && mission.progress >= mission.target;
export const groupDone = (missions: readonly Mission[]): boolean => missions.length > 0 && missions.every(missionDone);
/** Share of the bar that is filled, 0..1. */
export const missionShare = (mission: Mission): number => (mission.progress === null ? 0 : Math.min(1, Math.max(0, mission.progress / mission.target)));

/**
 * The single claim button: it takes the colour of the group it pays and can be pressed only when that group is finished.
 * A finished group comes first; otherwise it waits, locked, on Free Fire and then on EX GAME. Null when both were paid today.
 */
export function claimButton(status: MissionsStatus): { group: MissionGroup; ready: boolean } | null {
  const ff = !status.ff.claimed, ex = !status.ex.claimed;
  if (ff && groupDone(status.ff.missions)) return { group: 'ff', ready: true };
  if (ex && groupDone(status.ex.missions)) return { group: 'ex', ready: true };
  if (ff) return { group: 'ff', ready: false };
  if (ex) return { group: 'ex', ready: false };
  return null;
}

const ruForm = (n: number, one: string, few: string, many: string) => {
  const a = n % 100, b = n % 10;
  if (a >= 11 && a <= 14) return many;
  return b === 1 ? one : b >= 2 && b <= 4 ? few : many;
};

export function missionText(kind: MissionKind, n: number, lang: 'ro' | 'ru'): string {
  if (lang === 'ru') {
    switch (kind) {
      case 'kills': return `Сделай ${n} ${ruForm(n, 'килл', 'килла', 'киллов')}`;
      case 'games': return `Сыграй ${n} ${ruForm(n, 'матч', 'матча', 'матчей')}`;
      case 'videos': return `Опубликуй ${n} видео`;
      case 'stories': return `Выложи ${n} сторис`;
      case 'likes': return `Поставь ${n} ${ruForm(n, 'лайк', 'лайка', 'лайков')}`;
      case 'friends': return `Добавь ${n} ${ruForm(n, 'друга', 'друга', 'друзей')}`;
      case 'comments': return `Напиши ${n} ${ruForm(n, 'коммент', 'коммента', 'комментов')}`;
      case 'follows': return `Подпишись на ${n} ${ruForm(n, 'игрока', 'игроков', 'игроков')}`;
    }
  }
  const one = n === 1;
  switch (kind) {
    case 'kills': return one ? 'Fă un kill' : `Fă ${n} kill-uri`;
    case 'games': return one ? 'Joacă un meci' : `Joacă ${n} meciuri`;
    case 'videos': return one ? 'Publică un video' : `Publică ${n} videouri`;
    case 'stories': return one ? 'Postează un story' : `Postează ${n} story-uri`;
    case 'likes': return one ? 'Dă un like' : `Dă ${n} like-uri`;
    case 'friends': return one ? 'Adaugă un prieten' : `Adaugă ${n} prieteni`;
    case 'comments': return one ? 'Scrie un comentariu' : `Scrie ${n} comentarii`;
    case 'follows': return one ? 'Urmărește un jucător' : `Urmărește ${n} jucători`;
  }
}

/** Today's date where the app's days change (Chișinău). */
export const chisinauDay = (at: Date = new Date()): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Chisinau' }).format(at);
export const missionsKey = (userId: string | null | undefined) => ['missions', userId] as const;
export const missionsIntroKey = (userId: string) => `exg-missions-intro:${userId}`;
