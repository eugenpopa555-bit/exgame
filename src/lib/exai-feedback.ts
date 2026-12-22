/** What an EX AI account holder can send to the owner from the menu. */
export const FEEDBACK_KINDS = ['like', 'wish', 'problem'] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];
export const FEEDBACK_MIN = 3;
export const FEEDBACK_MAX = 2000;
/** Messages one account may send in a day; each one also e-mails the owner. */
export const FEEDBACK_DAILY = 8;
export const FEEDBACK_TOTAL_DAILY = 200;
export const FEEDBACK_PAGE = 60;

export const isFeedbackKind = (value: unknown): value is FeedbackKind => typeof value === 'string' && (FEEDBACK_KINDS as readonly string[]).includes(value);

/** The text as it is stored: trimmed, without control characters, never longer than the limit. */
export function feedbackText(value: unknown): string {
  if (typeof value !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, FEEDBACK_MAX);
}

export const FEEDBACK_LABEL: Record<FeedbackKind, [ro: string, ru: string, en: string]> = {
  like: ['Ce îmi place', 'Что мне нравится', 'What I like'],
  wish: ['Ce să adăugați', 'Что добавить', 'What to add'],
  problem: ['O problemă', 'Проблема', 'A problem'],
};

export type FeedbackRow = { id: string; email: string; name: string | null; kind: FeedbackKind; body: string; device: string; lang: string; status: 'new' | 'done'; createdAt: string };
export type ExaiAccountRow = { id: string; email: string; name: string | null; blocked: boolean; createdAt: string; lastSeenAt: string | null };
export type ExaiOverview = { accounts: number; activeToday: number; chats: number; messagesToday: number; feedbackNew: number };
