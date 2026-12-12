import { describe, expect, it } from 'vitest';
import { cleanFeedback, feedbackState, isGamePath, reviewDue, REVIEW_PLAY_MS, REVIEW_WAIT_MS } from '@/lib/feedback';

describe('app feedback rules', () => {
  it('asks the entry question until the player answers the current round', () => {
    expect(feedbackState(1, []).ask).toBe(true);
    expect(feedbackState(1, [{ kind: 'settings', round: 1 }]).ask).toBe(true);
    expect(feedbackState(1, [{ kind: 'update', round: 1 }]).ask).toBe(false);
  });

  it('asks everyone again when the administrator starts a new round', () => {
    expect(feedbackState(2, [{ kind: 'update', round: 1 }]).ask).toBe(true);
  });

  it('does not let an empty message pass', () => {
    expect(cleanFeedback('   ')).toBeNull();
    expect(cleanFeedback('ok')).toBeNull();
    expect(cleanFeedback('  merge bine  ')).toBe('merge bine');
    expect(cleanFeedback('a'.repeat(1001))).toBeNull();
  });

  it('offers a review only after a real game, never to someone who already rated, and not again for three days', () => {
    const now = 1_000_000_000;
    const base = { rated: false, ask: false, playedMs: REVIEW_PLAY_MS, lastAsked: 0, now };
    expect(reviewDue(base)).toBe(true);
    expect(reviewDue({ ...base, playedMs: REVIEW_PLAY_MS - 1 })).toBe(false);
    expect(reviewDue({ ...base, rated: true })).toBe(false);
    expect(reviewDue({ ...base, lastAsked: now - REVIEW_WAIT_MS + 1 })).toBe(false);
    expect(reviewDue({ ...base, lastAsked: now - REVIEW_WAIT_MS })).toBe(true);
    expect(isGamePath('/gaming')).toBe(false);
    expect(isGamePath('/gaming/ex-jump')).toBe(true);
  });
});
