import { safePushDestination } from './push-policy';

export function gamingAlertPath(path: unknown, fallback: string) {
  return safePushDestination(path) ?? fallback;
}

export function gamingAlertImage(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined;
  return /^https:\/\/exgame\.app\/gaming-notifications\/(morning|day|evening)\.jpg$/.test(url) ? url : undefined;
}