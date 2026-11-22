import { safePushDestination } from './push-policy';
import pianoCover from '@/assets/piano-tiles-cover.png.asset.json';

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