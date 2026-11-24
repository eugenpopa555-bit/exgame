import { safePushDestination } from './push-policy';
import pianoCover from '@/assets/piano-tiles-cover.png.asset.json';
import type { GameKey } from './game-schedule';

/** Only invitations/participation/reminders, never already-earned prize or result deliveries. */
export function promotedGame(imagePath: unknown, publicImageUrl: unknown): GameKey | 'any' | null {
  if (imagePath === 'games/piano-tiles.png') return 'piano-tiles';
  if (imagePath === 'games/lucky-wheel.png') return 'lucky-wheel';
  if (imagePath === 'games/diamond-racing.jpg') return 'diamond-racing';
  return gamingAlertImage(publicImageUrl) ? 'any' : null;
}

/** Only app-owned public artwork, never arbitrary delivery paths. */
export function gameAnnouncementImage(path: unknown): string | undefined {
  return path === 'games/piano-tiles.png' ? new URL(pianoCover.url, 'https://exgame.app').href : undefined;
}

export function gamingAlertPath(path: unknown, fallback: string) {
  return safePushDestination(path) ?? fallback;
}

export function gamingAlertImage(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined;
  return /^https:\/\/exgame\.app\/gaming-notifications\/(morning|day|evening)\.jpg$/.test(url) ? url : undefined;
}