/** Rules shared by the feedback window, the review prompt and the server functions that save them. */
export const FEEDBACK_MIN = 3;
export const FEEDBACK_MAX = 1000;
/** A review is offered only after a real play session, and not again for a few days. */
export const REVIEW_PLAY_MS = 45_000;
export const REVIEW_WAIT_MS = 3 * 24 * 60 * 60 * 1000;

/** The message as stored, or null when it is too short or too long to send. */
export function cleanFeedback(text: string): string | null {
  const body = text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return body.length >= FEEDBACK_MIN && body.length <= FEEDBACK_MAX ? body : null;
}

export type FeedbackRow = { kind: string; round: number };
export type FeedbackState = { ask: boolean; rated: boolean };

/** The entry question is owed once per round; a star review is asked for until one exists. */
export function feedbackState(round: number, rows: FeedbackRow[]): FeedbackState {
  return {
    ask: !rows.some((row) => row.kind === 'update' && row.round >= round),
    rated: rows.some((row) => row.kind === 'review'),
  };
}

/** A game screen, not the games list. */
export function isGamePath(path: string): boolean {
  return path.startsWith('/gaming/') && path.length > '/gaming/'.length;
}

export function reviewDue(input: { rated: boolean; ask: boolean; playedMs: number; lastAsked: number; now: number }): boolean {
  if (input.rated || input.ask) return false;
  if (input.playedMs < REVIEW_PLAY_MS) return false;
  return !input.lastAsked || input.now - input.lastAsked >= REVIEW_WAIT_MS;
}
