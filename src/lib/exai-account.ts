import { clipFileKind } from './exai-clip';
/**
 * EX AI accounts: people who sign in with Google in the separate EX AI app or at exgame.app/exai.
 * They are not players: they have no game profile and never receive a game session.
 * Shared by the page, the server and the tests.
 */
import { fileType, parseAttachments, type AiAttachment, type AiErrorCode } from './ex-ai';
import { parseStudio, type StudioId } from './ex-ai-studio';

export const ACCOUNT_PAGE = '/exai';
export const GOOGLE_PATH = '/api/public/ex-ai-google';
/** The only hosts registered with Google for this sign-in. */
export const GOOGLE_HOSTS = ['exgame.app', 'www.exgame.app'] as const;
export const SESSION_COOKIE = 'exai_session';
export const STATE_COOKIE = 'exai_state';
/** Held only by the app's own page: proves that this phone started the sign-in a code belongs to. */
export const APP_COOKIE = 'exai_app';
export const APP_PROOF = /^[0-9a-f]{64}$/;
export const SESSION_SECONDS = 30 * 86400;
export const STATE_SECONDS = 600;
export const CODE_MS = 120_000;
/** The separate Android app adds this word to its browser name. */
export const APP_AGENT = 'EXAIApp';
export const APP_RETURN = 'exai://login';

/** Every account spends the owner's AI credits, so each one and all together are capped per day. */
export const ACCOUNT_MSG_DAILY = 60;
export const ACCOUNT_MSG_TOTAL_DAILY = 600;
export const ACCOUNT_VOICE_DAILY = 6;
export const ACCOUNT_VOICE_TOTAL_DAILY = 40;
/** Pictures made in the chat and files sent for analysis, per account and for all accounts together. */
export const ACCOUNT_IMG_DAILY = 2;
export const ACCOUNT_IMG_TOTAL_DAILY = 20;
export const ACCOUNT_FILE_DAILY = 40;
/** Messages sent with the globe on start a paid internet search, per account and for all accounts together. */
export const ACCOUNT_WEB_DAILY = 25;
export const ACCOUNT_WEB_TOTAL_DAILY = 300;
export const ACCOUNT_TEXT_MAX = 2000;
export const ACCOUNT_HISTORY = 16;
export const ACCOUNT_CHATS_SHOWN = 100;
export const ACCOUNT_VOICE_TURNS = 40;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATE = /^([A-Za-z0-9_-]{32,64})\.(w|a([0-9a-f]{64}))$/;

export type AccountUi = 'ro' | 'ru' | 'en';
/** Attachments arrive unchecked here; the server keeps only those in the signed-in account's own folder. */
export type AccountChatInput = { chatId: string | null; text: string; lang: AccountUi; attachments: AiAttachment[]; mode: StudioId; web: boolean; timezone?: string };
export type AccountInfo = { email: string; name: string | null; picture: string | null };
export type AccountChat = { id: string; title: string; updatedAt: string; pinned: boolean; archived: boolean };
export type AccountLine = { id: string; role: 'user' | 'assistant'; text: string; attachments: AiAttachment[]; liked: boolean };

export const ACCOUNT_ERRORS: Record<AiErrorCode, [string, string, string]> = {
  limit: ['Limita de mesaje de azi a fost atinsă. Revino mâine.', 'Лимит сообщений на сегодня исчерпан. Возвращайся завтра.', "Today's message limit has been reached. Come back tomorrow."],
  image_limit: [`Limita de ${ACCOUNT_IMG_DAILY} imagini pe zi a fost atinsă. Încearcă din nou mâine.`, `Лимит в ${ACCOUNT_IMG_DAILY} изображения в день исчерпан. Попробуй завтра.`, `The limit of ${ACCOUNT_IMG_DAILY} pictures a day has been reached. Try again tomorrow.`],
  credits: ['EX AI este oprit temporar. Încearcă mai târziu.', 'EX AI временно остановлен. Попробуй позже.', 'EX AI is paused for now. Try again later.'],
  busy: ['EX AI este foarte ocupat acum. Încearcă din nou peste puțin timp.', 'EX AI сейчас очень занят. Попробуй чуть позже.', 'EX AI is very busy right now. Try again in a moment.'],
  refused: ['Nu pot ajuta cu această cerere.', 'Я не могу помочь с этим запросом.', "I can't help with this request."],
  failed: ['Nu am putut răspunde. Încearcă din nou.', 'Не удалось ответить. Попробуй ещё раз.', 'I could not answer. Try again.'],
};
export const accountError = (code: AiErrorCode, lang: AccountUi) => ACCOUNT_ERRORS[code][lang === 'ru' ? 1 : lang === 'en' ? 2 : 0];

const starts = (bytes: Uint8Array, at: number, text: string) => [...text].every((letter, index) => bytes[at + index] === letter.charCodeAt(0));
/**
 * What an uploaded file really is, judged by its first bytes and not by what the browser claims:
 * a photo, a PDF or plain text. Anything else is refused.
 */
export function accountFileKind(bytes: Uint8Array, name: string): { kind: 'image' | 'file'; ext: string; mime: string } | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { kind: 'image', ext: 'jpg', mime: 'image/jpeg' };
  if (bytes[0] === 0x89 && starts(bytes, 1, 'PNG')) return { kind: 'image', ext: 'png', mime: 'image/png' };
  if (starts(bytes, 0, 'RIFF') && starts(bytes, 8, 'WEBP')) return { kind: 'image', ext: 'webp', mime: 'image/webp' };
  if (starts(bytes, 0, 'GIF8')) return { kind: 'image', ext: 'gif', mime: 'image/gif' };
  const clip = clipFileKind(bytes);
  if (clip) return { kind: 'file', ...clip };
  const type = fileType(name);
  if (!type) return null;
  if (type.ext === 'pdf') return starts(bytes, 0, '%PDF') ? { kind: 'file', ...type } : null;
  // Text files hold no zero bytes; a renamed program or archive does.
  return bytes.subarray(0, 4096).includes(0) ? null : { kind: 'file', ...type };
}

/** The address Google returns to; only the registered hosts are ever used. */
export function googleRedirect(host: string | null | undefined): string | null {
  const clean = (host ?? '').toLowerCase();
  return (GOOGLE_HOSTS as readonly string[]).includes(clean) ? `https://${clean}${GOOGLE_PATH}` : null;
}

export function readCookie(header: string | null | undefined, name: string): string | null {
  for (const part of (header ?? '').split(';')) {
    const at = part.indexOf('=');
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim() || null;
  }
  return null;
}

/**
 * The value that ties Google's answer to the browser that asked. A sign-in started by the Android
 * app also carries the fingerprint of a secret kept in that app's page, so the code it produces
 * works only on the phone that asked for it.
 */
export function makeState(nonce: string, appProof: string | null) { return `${nonce}.${appProof ? `a${appProof}` : 'w'}`; }
export function parseState(value: unknown): { nonce: string; appProof: string | null } | null {
  const match = typeof value === 'string' ? STATE.exec(value) : null;
  return match?.[1] ? { nonce: match[1], appProof: match[3] ?? null } : null;
}

export function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Google's answer is accepted only when it carries the same value as this browser's cookie. */
export function stateMatches(cookie: string | null, posted: unknown): { nonce: string; appProof: string | null } | null {
  const parsed = parseState(posted);
  return parsed && cookie && typeof posted === 'string' && sameText(cookie, posted) ? parsed : null;
}

export function parseAccountChat(raw: unknown): AccountChatInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const body = raw as Record<string, unknown>;
  const text = typeof body['text'] === 'string' ? body['text'].trim().slice(0, ACCOUNT_TEXT_MAX) : '';
  const attachments = parseAttachments(body['attachments']).map(({ kind, path, name, mime }) => ({ kind, path, name, mime }));
  if (!text && !attachments.length) return null;
  const chat = body['chatId'];
  if (chat !== null && chat !== undefined && (typeof chat !== 'string' || !UUID.test(chat))) return null;
  const lang = body['lang'] === 'ru' || body['lang'] === 'en' ? body['lang'] : 'ro';
  return { chatId: typeof chat === 'string' ? chat : null, text, lang, attachments, mode: parseStudio(body['mode']), web: body['web'] === true, ...(typeof body['timezone']==='string' && body['timezone'].length<=80 ? {timezone:body['timezone']} : {}) };
}

export function chatTitle(text: string) {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > 60 ? `${line.slice(0, 57)}…` : line || 'Chat';
}

export function accountPagePath(path: string) { return path.replace(/\/+$/, '').toLowerCase() === ACCOUNT_PAGE; }
