/** Shared, pure rules for the EX AI chat: limits, attachment checks and the stream protocol. */
export const AI_BUCKET = 'ai-chat';
export const AI_TEXT_MAX = 4000;
export const AI_ATTACH_MAX = 4;
export const AI_FILE_MAX = 8 * 1024 * 1024;
/** Daily caps per player; the owner pays for every answer and image. */
export const AI_DAILY_MESSAGES = 300;
export const AI_DAILY_IMAGES = 2;
export const AI_FILE_TYPES: Record<string, string> = { pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json', log: 'text/plain' };

export type AiAttachment = { kind: 'image' | 'file'; path: string; name: string; mime: string; generated?: boolean; prompt?: string };
export type AiMessage = { id: string; role: 'user' | 'assistant'; body: string; attachments: AiAttachment[]; created_at: string };
export type AiThread = { id: string; title: string; pinned: boolean; archived: boolean; locked: boolean; updated_at: string };

/** What the chat endpoint streams back, one JSON object per line. */
export type AiStreamEvent =
  | { t: 'thread'; id: string; title: string; userMessageId: string }
  | { t: 'delta'; text: string }
  | { t: 'drawing' }
  | { t: 'searching' }
  | { t: 'image'; attachment: AiAttachment }
  | { t: 'done'; id: string; body: string }
  | { t: 'ideas'; items: string[] }
  | { t: 'error'; code: AiErrorCode }
  | { t: 'ping' };
export type AiErrorCode = 'limit' | 'image_limit' | 'credits' | 'busy' | 'refused' | 'failed';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);

/** A stored file belongs to a player only when it sits directly in that player's own folder. */
export function ownsPath(userId: string, path: unknown): path is string {
  if (typeof path !== 'string' || !isUuid(userId)) return false;
  const [folder, file, ...rest] = path.split('/');
  return folder === userId && rest.length === 0 && !!file && /^[\w-]{1,80}\.[a-z0-9]{2,5}$/i.test(file);
}

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '');

/** Repairs attachments read from the database or sent by a browser; anything malformed is dropped. */
export function parseAttachments(value: unknown, userId?: string): AiAttachment[] {
  if (!Array.isArray(value)) return [];
  const out: AiAttachment[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const kind = item['kind'] === 'image' ? 'image' : item['kind'] === 'file' ? 'file' : null;
    const path = item['path'];
    if (!kind || typeof path !== 'string' || (userId ? !ownsPath(userId, path) : !path)) continue;
    const prompt = text(item['prompt'], 600);
    out.push({ kind, path, name: text(item['name'], 80) || 'fișier', mime: text(item['mime'], 80), ...(item['generated'] === true ? { generated: true } : {}), ...(prompt ? { prompt } : {}) });
    if (out.length >= AI_ATTACH_MAX) break;
  }
  return out;
}

/** The assistant ends an answer with this mark and a few follow-up ideas; players never see the line. */
export const AI_IDEAS_MARK = '§§';
/** Separates the visible answer from the follow-up ideas, holding back a mark that is still arriving. */
export function splitIdeas(raw: string): { body: string; ideas: string[] } {
  const at = raw.indexOf(AI_IDEAS_MARK);
  if (at < 0) return { body: raw.endsWith('§') ? raw.slice(0, -1) : raw, ideas: [] };
  const ideas = raw.slice(at + AI_IDEAS_MARK.length).split(/[|\n]/).map((idea) => idea.replace(/\s+/g, ' ').replace(/^[\s\-•*\d.)]+/, '').trim().slice(0, 60)).filter(Boolean).slice(0, 3);
  return { body: raw.slice(0, at), ideas };
}
/** Shown under an answer that came without its own ideas, such as a reopened conversation. */
export const AI_FALLBACK_IDEAS: [string[], string[]] = [['Explică mai simplu', 'Dă-mi un exemplu', 'Spune-mi mai multe'], ['Объясни проще', 'Приведи пример', 'Расскажи подробнее']];

/** The first words of the first message name the conversation. */
export function threadTitle(message: string, fallback: string): string {
  const clean = message.replace(/\s+/g, ' ').trim();
  if (!clean) return fallback;
  return clean.length > 48 ? `${clean.slice(0, 47).trimEnd()}…` : clean;
}

export function fileType(name: string): { ext: string; mime: string } | null {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  const mime = AI_FILE_TYPES[ext];
  return mime ? { ext, mime } : null;
}

/** Splits buffered stream text into complete events, returning the unfinished tail. */
export function readEvents(buffer: string): { events: AiStreamEvent[]; rest: string } {
  const lines = buffer.split('\n');
  const rest = lines.pop() ?? '';
  const events: AiStreamEvent[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    try { const event = JSON.parse(line) as AiStreamEvent; if (event && typeof event.t === 'string') events.push(event); } catch { /* A damaged line is skipped. */ }
  }
  return { events, rest };
}

export const AI_ERRORS: Record<AiErrorCode, [string, string]> = {
  limit: [`Ai atins limita de ${AI_DAILY_MESSAGES} de mesaje pe zi. Revino mâine.`, `Ты достиг лимита в ${AI_DAILY_MESSAGES} сообщений в день. Возвращайся завтра.`],
  image_limit: [`Ai atins limita de ${AI_DAILY_IMAGES} imagini pe zi. Încearcă din nou mâine.`, `Ты достиг лимита в ${AI_DAILY_IMAGES} изображений в день. Попробуй завтра.`],
  credits: ['EX AI este indisponibil momentan. Încearcă mai târziu.', 'EX AI сейчас недоступен. Попробуй позже.'],
  busy: ['EX AI este foarte ocupat acum. Încearcă din nou peste puțin timp.', 'EX AI сейчас очень занят. Попробуй чуть позже.'],
  refused: ['Nu pot ajuta cu această cerere.', 'Я не могу помочь с этим запросом.'],
  failed: ['Nu am putut răspunde. Încearcă din nou.', 'Не удалось ответить. Попробуй ещё раз.'],
};

/** Archived chats remain saved, but are shown only in their own list. */
export function visibleAiThreads(threads: AiThread[], archived: boolean, search: string): AiThread[] {
  const q = search.trim().toLowerCase();
  return threads.filter((thread) => thread.archived === archived && (!q || thread.title.toLowerCase().includes(q)));
}
export const validAiCode = (code: string) => /^[0-9]{6}$/.test(code);
