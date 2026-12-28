import { isUuid } from './ex-ai';
import { VIDEO_SECONDS } from './ex-video';

/** A film is a chain of short sequences from one screenplay, asked for in Video mode by naming a length. */
export const FILM_MARK = ':::exai-film';
export const FILM_MAX_SECONDS = 300;
export const FILM_MIN_SECONDS = 10;
export const FILM_MAX_SCENES = FILM_MAX_SECONDS / VIDEO_SECONDS;
export const FILM_PHOTOS = 3;
export const FILM_DAILY = 1;
export const FILM_TOTAL_DAILY = 5;
export const hasFilm = (body: string) => body.startsWith(`${FILM_MARK}\n`);

const MINUTE = '(?:minute|minuta|minut|mins?|минуты|минуту|минута|минут|мин)';
const SECOND = '(?:secunde|secunda|seconds?|secs?|sec|секунды|секунду|секунда|секунд|сек)';
const plain = (text: string) => text.toLowerCase().normalize('NFC').replace(/[ăâ]/g, 'a').replace(/î/g, 'i').replace(/[șş]/g, 's').replace(/[țţ]/g, 't');

/**
 * The length the person named, in seconds, or null when the prompt names none longer than one
 * sequence (then it stays a single clip). Longer wishes are cut to the maximum, never refused.
 */
export function filmLength(text: string): number | null {
  const t = plain(text);
  let seconds = 0;
  const minutes = t.match(new RegExp(`(\\d{1,3}(?:[.,]\\d)?)\\s*(?:de\\s+)?${MINUTE}(?![\\p{L}])`, 'u'));
  if (minutes?.[1]) seconds += Number(minutes[1].replace(',', '.')) * 60;
  else if (new RegExp(`(?:^|[^\\p{L}])(?:un|o|one|a|одну|одна|одной)\\s+${MINUTE}(?![\\p{L}])`, 'u').test(t)) seconds += 60;
  const secs = t.match(new RegExp(`(\\d{1,3})\\s*(?:de\\s+)?${SECOND}(?![\\p{L}])`, 'u'));
  if (secs?.[1]) seconds += Number(secs[1]);
  if (!Number.isFinite(seconds) || seconds < FILM_MIN_SECONDS) return null;
  return Math.min(FILM_MAX_SECONDS, Math.round(seconds));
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
