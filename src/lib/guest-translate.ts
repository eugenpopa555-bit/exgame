/** The translator page that opens from its own link, without an account. Shared by the page, Admin and the server. */
export const GUEST_KEY_PATTERN = /^[A-Za-z0-9]{20,40}$/;
export const GUEST_DAILY_DEFAULT = 20;
export const GUEST_DAILY_MAX = 200;
/** One phone or network may start this many translations a day through the link. */
export const GUEST_PER_VISITOR_DAILY = 8;

export type GuestLinkRow = { key: string | null; enabled: boolean; owner_id: string | null };

/** The link opens only while it is switched on, has an owner and the address carries its exact key. */
export function guestLinkOpen(row: GuestLinkRow | null | undefined, given: unknown): row is GuestLinkRow & { key: string; owner_id: string } {
  if (!row || !row.enabled || !row.key || !row.owner_id) return false;
  if (typeof given !== 'string' || !GUEST_KEY_PATTERN.test(given) || given.length !== row.key.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ row.key.charCodeAt(i);
  return diff === 0;
}

/** What a call does: the translator when asked for, otherwise the EX AI conversation. */
export function liveMode(requested: string | null): 'voice' | 'translate' {
  return requested === 'translate' ? 'translate' : 'voice';
}

/**
 * What a call may touch. A ticket issued through the link belongs to nobody's account: it never
 * reads the owner's chats, never learns the owner's name and never runs the tools that draw,
 * search or save into a conversation.
 */
export function liveAccess(guest: boolean): { memory: boolean; tools: boolean; nickname: boolean } {
  return { memory: !guest, tools: !guest, nickname: !guest };
}

/** Written chat through the link: how much one visitor and all visitors together may send per day. */
export const GUEST_MSG_PER_VISITOR = 40;
export const GUEST_MSG_DAILY = 300;
export const GUEST_TEXT_MAX = 2000;
export const GUEST_HISTORY_MAX = 12;
export type GuestUi = 'ro' | 'ru' | 'en';
export type GuestTurn = { role: 'user' | 'assistant'; text: string };
export type GuestChatInput = { key: string; text: string; history: GuestTurn[]; lang: GuestUi };

/** Reads the link page's chat request; the conversation lives on the visitor's phone, so its size is bounded here. */
export function parseGuestChat(raw: unknown): GuestChatInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const body = raw as Record<string, unknown>;
  const key = body['key'];
  const text = typeof body['text'] === 'string' ? body['text'].trim().slice(0, GUEST_TEXT_MAX) : '';
  if (typeof key !== 'string' || !GUEST_KEY_PATTERN.test(key) || !text) return null;
  const history: GuestTurn[] = [];
  for (const item of Array.isArray(body['history']) ? body['history'].slice(-GUEST_HISTORY_MAX) : []) {
    if (!item || typeof item !== 'object') continue;
    const turn = item as Record<string, unknown>;
    const said = typeof turn['text'] === 'string' ? turn['text'].trim().slice(0, GUEST_TEXT_MAX) : '';
    if (said && (turn['role'] === 'user' || turn['role'] === 'assistant')) history.push({ role: turn['role'], text: said });
  }
  const lang = body['lang'] === 'ru' || body['lang'] === 'en' ? body['lang'] : 'ro';
  return { key, text, history, lang };
}

export function guestDailyLimit(value: unknown): number {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(GUEST_DAILY_MAX, Math.max(1, n)) : GUEST_DAILY_DEFAULT;
}

export function guestLinkPath(key: string) { return `/traducator/${key}`; }
/** The whole EX AI page (chat, voice, translator) behind the same key. */
export function guestAiPath(key: string) { return `/ex-ai/${key}`; }

/** The short public address exgame.app/AI, in any letter case. */
export function shortAiPath(path: string) { return path.replace(/\/+$/, '').toLowerCase() === '/ai'; }
/** The key the short address forwards to; nothing while the owner has the link switched off. */
export function guestShortKey(row: GuestLinkRow | null | undefined): string | null {
  return row && row.enabled && row.owner_id && row.key && GUEST_KEY_PATTERN.test(row.key) ? row.key : null;
}
