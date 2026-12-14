import { describe, expect, it } from 'vitest';
import { asReactionStatus, averageReaction, reactionSeconds, reactionVerdict } from '@/lib/reaction-training';

describe('reaction training result', () => {
  it('averages only the caught coins', () => {
    expect(averageReaction([300, 400, 500])).toBe(400);
    expect(averageReaction([])).toBe(0);
  });
  it('says whether the player is good', () => {
    expect(reactionVerdict(10, 380)).toBe('lightning');
    expect(reactionVerdict(9, 450)).toBe('lightning');
    expect(reactionVerdict(9, 451)).toBe('good');
    expect(reactionVerdict(7, 650)).toBe('good');
    expect(reactionVerdict(6, 300)).toBe('slow');
    expect(reactionVerdict(10, 900)).toBe('slow');
    expect(reactionVerdict(0, 0)).toBe('slow');
  });
  it('formats the reaction and reads the status', () => {
    expect(reactionSeconds(420)).toBe('0,42');
    expect(asReactionStatus({ done: false })).toEqual({ done: false });
    expect(asReactionStatus({})).toBeNull();
  });
});
