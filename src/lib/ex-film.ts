import { isUuid } from './ex-ai';
import { VIDEO_SECONDS } from './ex-video';

/** A film is a chain of short sequences from one screenplay, after a length is specified or chosen. */
export const FILM_MARK = ':::exai-film';
export const FILM_MAX_SECONDS = 300;
export const FILM_MIN_SECONDS = 10;
export const FILM_MAX_SCENES = FILM_MAX_SECONDS / VIDEO_SECONDS;
export const FILM_PHOTOS = 3;
export const FILM_DAILY = 1;
export const FILM_TOTAL_DAILY = 5;
export const hasFilm = (body: string) => body.startsWith(`${FILM_MARK}\n`);
export const FILM_DURATION_MARK = ':::exai-film-duration';
export const needsFilmDuration = (body: string) => body.startsWith(`${FILM_DURATION_MARK}\n`);
export const FILM_MINUTES = [1, 2, 3, 4, 5] as const;
export const filmDurationQuestion = (lang: 'ro' | 'ru' | 'en') => `${FILM_DURATION_MARK}\n${lang === 'ru' ? 'Какой длины сделать фильм? Выбери от 1 до 5 минут — затем я начну создавать связанные сцены.' : lang === 'en' ? 'How long should the film be? Choose 1 to 5 minutes, then I’ll start creating the connected scenes.' : 'Ce durată vrei pentru film? Alege de la 1 la 5 minute, apoi încep să creez secvențele legate între ele.'}`;

const MINUTE = '(?:minutes?|minunte|minuta|minut|mins?|минуты|минуту|минута|минут|мин)';
const SECOND = '(?:secunde|secunda|seconds?|secs?|sec|секунды|секунду|секунда|секунд|сек)';
const plain = (text: string) => text.toLowerCase().normalize('NFC').replace(/[ăâ]/g, 'a').replace(/î/g, 'i').replace(/[șş]/g, 's').replace(/[țţ]/g, 't');

/**
 * The length the person named, in seconds, or null when absent. Short explicit clips remain
 * available; missing lengths require a choice. Longer wishes are cut to the maximum.
 */
export function videoLength(text: string): number | null {
  const t = plain(text);
  let seconds = 0;
  const minutes = t.match(new RegExp(`(\\d{1,3}(?:[.,]\\d)?)\\s*(?:de\\s+)?${MINUTE}(?![\\p{L}])`, 'u'));
  if (minutes?.[1]) seconds += Number(minutes[1].replace(',', '.')) * 60;
  else if (new RegExp(`(?:^|[^\\p{L}])(?:un|o|one|a|одну|одна|одной)\\s+${MINUTE}(?![\\p{L}])`, 'u').test(t)) seconds += 60;
  else {
    const words = [['doua|doi|two|две|два', 2], ['trei|three|три', 3], ['patru|four|четыре', 4], ['cinci|five|пять', 5]] as const;
    for (const [word, count] of words) if (new RegExp(`(?:^|[^\\p{L}])(?:${word})\\s+${MINUTE}(?![\\p{L}])`, 'u').test(t)) { seconds += count * 60; break; }
  }
  const secs = t.match(new RegExp(`(\\d{1,3})\\s*(?:de\\s+)?${SECOND}(?![\\p{L}])`, 'u'));
  if (secs?.[1]) seconds += Number(secs[1]);
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  return Math.min(FILM_MAX_SECONDS, Math.round(seconds));
}

export function filmLength(text: string): number | null {
  const seconds = videoLength(text);
  return seconds !== null && seconds >= FILM_MIN_SECONDS ? seconds : null;
}

/** Only the immediately preceding saved question can continue its own story. */
export function filmDurationSource<T extends { role: string; body: string }>(rows: T[], text: string): T | null {
  const last = rows.at(-1), source = rows.at(-2);
  const selected = videoLength(text) ?? (/^[1-5]$/.test(text.trim()) ? Number(text.trim()) * 60 : null);
  return selected && last?.role === 'assistant' && needsFilmDuration(last.body) && source?.role === 'user' ? source : null;
}

/** How many sequences a film of that length has. */
export const filmScenes = (seconds: number) => Math.min(FILM_MAX_SCENES, Math.max(2, Math.ceil(seconds / VIDEO_SECONDS)));

/** Each finished sequence has a fixed place in the owner's own folder. */
export const filmScenePath = (owner: string, messageId: string, index: number) => `${owner}/film-${messageId}-${String(index).padStart(2, '0')}.mp4`;

/** Every place a film's sequences can occupy, for cleanup when its conversation is deleted. */
export function filmMessagePaths(owner: string, message: { id: string; body: string }): string[] {
  if (!isUuid(owner) || !isUuid(message.id) || !hasFilm(message.body)) return [];
  return Array.from({ length: FILM_MAX_SCENES }, (_, index) => filmScenePath(owner, message.id, index));
}

export type FilmState = 'planning' | 'running' | 'completed' | 'failed' | 'stopped' | 'unknown' | 'busy';
export type FilmReason = 'credits' | 'limit' | 'plan' | 'scene';
export type FilmView = { state: FilmState; total: number; done: number; progress: number; title: string; reason?: FilmReason; urls?: string[] };

/** The screenplay is model output: keep only a usable title, one fixed description and real scenes. */
export function parseFilmPlan(value: unknown, total: number): { title: string; bible: string; scenes: string[] } | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const bible = typeof v['bible'] === 'string' ? v['bible'].trim().slice(0, 1600) : '';
  const list = Array.isArray(v['scenes']) ? v['scenes'] : [];
  const scenes = list.flatMap((item) => (typeof item === 'string' && item.trim() ? [item.trim().slice(0, 500)] : [])).slice(0, total);
  if (!bible || scenes.length < 2) return null;
  return { title: typeof v['title'] === 'string' ? v['title'].trim().slice(0, 80) : '', bible, scenes };
}

/** One sequence's prompt: the same description every time, only the action changes. */
export function filmScenePrompt(plan: { bible: string; scenes: string[] }, index: number, withPrevious: boolean, photos: number): string {
  const scene = plan.scenes[index] ?? '';
  const before = index > 0 ? plan.scenes[index - 1] ?? '' : '';
  return [
    `One continuous film, sequence ${index + 1} of ${plan.scenes.length}. Keep exactly the same characters, faces, clothes, art style, colours and place in every sequence.`,
    `FILM DESCRIPTION (unchanged for the whole film): ${plan.bible}`,
    photos ? 'The attached photos show the main subject: keep it looking exactly like that.' : '',
    index === 0 ? 'This is the opening sequence.' : `The previous sequence was: ${before}`,
    withPrevious ? 'The attached video is the previous sequence. Start from its last moment and continue the action; do not repeat it.' : index > 0 ? 'Start exactly where the previous sequence ended.' : '',
    `NOW SHOW: ${scene}`,
    'No titles, captions, subtitles or watermarks on screen.',
  ].filter(Boolean).join('\n');
}
