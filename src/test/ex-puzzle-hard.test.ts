import { describe, expect, it } from 'vitest';
import { PUZZLE_LEVELS_HARD, PUZZLE_RULES, createPuzzle, movePuzzle, puzzleAttemptWithinTime, puzzlePlaced, puzzleTimeMs, replayPuzzle, type PuzzleEvent } from '@/game/puzzle/sim';
import { PUZZLE_PICTURES } from '@/game/puzzle/pictures';

/** Walks every piece home one neighbour at a time and turns it when it lies upside down. */
function solve(seed: number, version: number) {
  const s = createPuzzle(seed, version), events: PuzzleEvent[] = [], perLevel: number[] = [];
  const go = (a: number, b: number) => { events.push([a, b]); movePuzzle(s, a, b); };
  while (!s.won) {
    const level = s.level, before = events.length;
    for (let i = 0; i < s.piece.length && s.level === level; i++) {
      let j = s.piece.indexOf(i);
      while (s.level === level && j % s.cols !== i % s.cols) { const n = j % s.cols > i % s.cols ? j - 1 : j + 1; go(j, n); j = n; }
      while (s.level === level && j !== i) { go(j, j - s.cols); j -= s.cols; }
      if (s.level === level && s.flip[i]) go(i, i);
    }
    perLevel.push(events.length - before);
    if (events.length > 7000) throw new Error('solver is stuck');
  }
  return { s, events, perLevel };
}

describe('EX PUZZLE harder rules (owner: players win too quickly)', () => {
  it('new attempts get rules 3: ten pictures from 12 to 48 pieces, 38 seconds to 5 minutes 20', () => {
    expect(PUZZLE_RULES).toBe(3);
    expect(PUZZLE_LEVELS_HARD.length).toBe(10);
    expect(PUZZLE_LEVELS_HARD[0].cols * PUZZLE_LEVELS_HARD[0].rows).toBe(12);
    expect(PUZZLE_LEVELS_HARD[9].cols * PUZZLE_LEVELS_HARD[9].rows).toBe(48);
    expect(puzzleTimeMs(0, 3)).toBe(38_000); expect(puzzleTimeMs(9, 3)).toBe(320_000);
    for (let i = 1; i < 10; i++) expect(puzzleTimeMs(i, 3)).toBeGreaterThan(puzzleTimeMs(i - 1, 3));
  });
  it('is harder than the previous rules on every picture: more pieces and less time for each needed move', () => {
    const hard = solve(77, 3), old = solve(77, 2);
    for (let i = 0; i < 10; i++) {
      expect(hard.perLevel[i]!).toBeGreaterThan(old.perLevel[i]!);
      expect(puzzleTimeMs(i, 3) / hard.perLevel[i]!).toBeLessThan(puzzleTimeMs(i, 2) / old.perLevel[i]!);
    }
  });
  it('pieces lie upside down from the first picture and none starts in its place', () => {
    let flipped = 0;
    for (let seed = 1; seed <= 40; seed++) { const s = createPuzzle(seed, 3); expect(s.canFlip).toBe(true); expect(puzzlePlaced(s)).toBe(0); flipped += s.flip.filter(Boolean).length; }
    expect(flipped).toBeGreaterThan(40 * 12 * 0.25);
  });
  it('every board stays solvable with neighbour moves and the server replay agrees', () => {
    for (const seed of [1, 77, -5, 123456]) {
      const { s, events } = solve(seed, 3);
      expect(s.score).toBe(10_000);
      expect(replayPuzzle(seed, events, 3)).toMatchObject({ won: true, score: 10_000, moves: s.moves });
      expect(replayPuzzle(seed, events, 2).won).toBe(false);
    }
  });
  it('attempts started under older rules keep their boards and clocks', () => {
    expect(puzzleTimeMs(0, 2)).toBe(31_000); expect(puzzleTimeMs(0, true)).toBe(31_000); expect(puzzleTimeMs(0, 0)).toBe(45_000);
    expect(createPuzzle(9, 2).piece.length).toBe(9); expect(createPuzzle(9, 0).piece.length).toBe(9); expect(createPuzzle(9, 3).piece.length).toBe(12);
    expect(replayPuzzle(77, solve(77, 2).events, 2).won).toBe(true);
  });
  it('the server allows a rules-3 run its ten clocks plus a short grace and no more', () => {
    expect(puzzleAttemptWithinTime(3, 0, false, 1_500_000 + 29_000)).toBe(true);
    expect(puzzleAttemptWithinTime(3, 0, false, 1_500_000 + 31_000)).toBe(false);
    expect(puzzleAttemptWithinTime(3, 0, true, 9_000_000)).toBe(true);
  });
  it('has 60 different pictures', () => {
    expect(PUZZLE_PICTURES.length).toBe(60); expect(new Set(PUZZLE_PICTURES).size).toBe(60);
  });
});
