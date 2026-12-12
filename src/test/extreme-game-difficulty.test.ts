import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createRunner, replayRunner, stepRunner } from '@/game/runner/sim';
import { createJump, replayJump, stepJump, JUMP } from '@/game/jump/sim';
import { createDash, replayDash, stepDash, type DashEvent } from '@/game/dash/sim';
import { createSwing, replaySwing, EXTREME_SWING, SWING } from '@/game/swing/sim';
import { createPuzzle, puzzleTimeMs, puzzleAttemptWithinTime, movePuzzle, replayPuzzle, type PuzzleEvent } from '@/game/puzzle/sim';
import { createRaceState, seedCourse, startRace, stepRace, finishPrize } from '@/game/diamond-racing/rules';
import { packRaceFrame, readRaceFrame, replayRace } from '@/game/diamond-racing/replay';

describe('Extreme difficulty only for new verified attempts', () => {
  it('Runner accelerates faster with tighter, still jumpable obstacle intervals; replay agrees', () => {
    const old = createRunner(42), hard = createRunner(42, 2);
    for (let i = 0; i < 100; i++) { stepRunner(old, false, false); stepRunner(hard, false, false); }
    expect(hard.speed).toBeGreaterThan(old.speed);
    const oldRow = createRunner(42), hardRow = createRunner(42, 2);
    for (const row of [oldRow, hardRow]) { row.speed = 12; row.gap = 0; stepRunner(row, false, false); }
    expect(hardRow.gap).toBeLessThan(oldRow.gap);
    expect(hardRow.gap / hardRow.speed).toBeGreaterThan(37);
    expect(hard.obstacles.length).toBeGreaterThan(0);
    expect(replayRunner(42, [], hard.tick, 2)).toEqual(hard);
    expect(old.extreme).toBe(false);
  });
  it('Flame Jump has narrower reachable steps, and unchanged input replay', () => {
    const old = createJump(17), hard = createJump(17, 2);
    expect(hard.platforms[1]!.w).toBeLessThan(old.platforms[1]!.w);
    for (let i = 2; i < hard.platforms.length; i++) {
      const a = hard.platforms[i - 1]!, b = hard.platforms[i]!;
      expect(b.y - a.y).toBeLessThan(JUMP.bounce * JUMP.bounce / (2 * JUMP.gravity));
      expect(Math.abs(b.x - a.x)).toBeLessThanOrEqual(175);
    }
    for (let i = 0; i < 240 && !hard.dead; i++) stepJump(hard, null, false);
    expect(replayJump(17, [], hard.tick, 2)).toEqual(hard);
  });
  it('Penguin has two hearts, higher speed and remains beatable by a precise player', () => {
    const s = createDash(1, 2), events: DashEvent[] = [];
    expect(s.lives).toBe(2);
    while (!s.dead && !s.won) {
      const row = s.items.find(it => !it.gone && it.kind !== 2 && it.kind !== 3 && it.z + 22 >= s.dist);
      let move: -1 | 0 | 1 = 0, jump = false;
      if (row && row.z - s.dist < 160) {
        if (row.kind === 1) jump = s.air === 0 && row.z - s.dist < 22 + s.speed * 5;
        else {
          const blocked = s.items.filter(it => !it.gone && it.z === row.z && (it.kind === 0 || it.kind === 4)).map(it => it.lane);
          if (blocked.includes(s.lane)) move = s.lane > 0 && !blocked.includes(s.lane - 1) ? -1 : 1;
        }
      }
      if (move) events.push([s.tick + 1, move < 0 ? 1 : 2]);
      if (jump) events.push([s.tick + 1, 3]);
      stepDash(s, move, jump);
    }
    expect(s.won).toBe(true);
    expect(replayDash(1, events, s.tick, 2).score).toBe(15_000);
    expect(createDash(1).lives).toBe(3);
    const hearts = createDash(1, 2);
    hearts.items = [{ id: 9000, z: 1, lane: 1, kind: 3, gone: false }];
    stepDash(hearts, 0, false); expect(hearts.lives).toBe(2);
  });
  it('Swing reduces mistake allowance and fury without modifying old hard attempts', () => {
    const old = createSwing(-2), hard = createSwing(-2, 2);
    expect(old.lives).toBe(3); expect(hard.lives).toBe(2);
    expect(EXTREME_SWING.reach).toBeLessThan(SWING.reach);
    expect(EXTREME_SWING.crackTicks).toBeLessThan(SWING.crackTicks);
    expect(EXTREME_SWING.furyNeed).toBeGreaterThan(SWING.furyNeed);
    expect(EXTREME_SWING.furyTicks).toBeLessThan(SWING.furyTicks);
    expect(replaySwing(-2, [], 200, 2).extreme).toBe(true);
    expect(replaySwing(-2, [], 200).extreme).toBe(false);
  });
  it('Puzzle clocks are 30% shorter and all ten neighbour-only boards stay solvable', () => {
    expect(puzzleTimeMs(0, true)).toBe(31_000); expect(puzzleTimeMs(9, true)).toBe(210_000);
    expect(puzzleTimeMs(0)).toBe(45_000);
    expect(puzzleAttemptWithinTime(2, 0, false, 500_000)).toBe(true);
    expect(puzzleAttemptWithinTime(2, 0, false, 1_100_000)).toBe(false);
    expect(puzzleAttemptWithinTime(0, 0, false, 1_100_000)).toBe(true);
    expect(puzzleAttemptWithinTime(2, 0, true, 1_100_000)).toBe(true);
    const s = createPuzzle(77, 2), events: PuzzleEvent[] = [];
    const go = (a: number, b: number) => { events.push([a,b]); movePuzzle(s,a,b); };
    while (!s.won) {
      const level = s.level;
      for (let i = 0; i < s.piece.length && s.level === level; i++) {
        let j = s.piece.indexOf(i);
        while (s.level === level && j % s.cols !== i % s.cols) { const n = j % s.cols > i % s.cols ? j - 1 : j + 1; go(j,n); j=n; }
        while (s.level === level && j !== i) { go(j,j-s.cols); j-=s.cols; }
        if (s.level === level && s.flip[i]) go(i,i);
      }
      expect(events.length).toBeLessThan(8000);
    }
    expect(replayPuzzle(77, events, 2)).toMatchObject({ won:true, score:10_000 });
  });
  it('Racing narrows diamond collection, adds obstacles, preserves replay and keeps DEMO unchanged', () => {
    const old = createRaceState(), hard = createRaceState(); seedCourse(old,77); seedCourse(hard,77,2);
    expect(hard.obstacles.length).toBe(old.obstacles.length + 8);
    expect(Math.abs(hard.diamonds[0]!.lateral)).toBeGreaterThan(Math.abs(old.diamonds[0]!.lateral));
    startRace(hard); const frames: number[] = [];
    while (hard.phase === 'running') { const frame = packRaceFrame(1/60,{ throttle:1, brake:0, steer:0 }); frames.push(frame); const step=readRaceFrame(frame); stepRace(hard,step.input,step.dt); }
    expect(replayRace(77,frames,2)).toMatchObject({ phase:hard.phase, collected:hard.collected, prize:finishPrize(hard) });
    const demo=createRaceState('versus');seedCourse(demo,77,2);expect(demo.extreme).toBe(false);expect(demo.obstacles).toEqual([]);
  });
});

it('stored rules preserve existing attempts and force new starts into extreme rules for all six games', async () => {
  const db = new PGlite();
  const tables = ['runner_sessions', 'jump_sessions', 'dash_sessions', 'swing_sessions', 'puzzle_sessions', 'racing_sessions'];
  try {
    for (const table of tables) await db.exec(`CREATE TABLE ${table}(id integer PRIMARY KEY); INSERT INTO ${table} VALUES(1);`);
    await db.exec(readFileSync('drizzle/migrations/0163_score_game_rules_versions.sql', 'utf8'));
    await db.exec(readFileSync('drizzle/migrations/0164_new_score_attempts_extreme_default.sql', 'utf8'));
    for (const table of tables) {
      await db.exec(`INSERT INTO ${table}(id) VALUES(2)`);
      expect((await db.query(`SELECT rules_version FROM ${table} ORDER BY id`)).rows).toEqual([{ rules_version: 0 }, { rules_version: 2 }]);
    }
  } finally { await db.close(); }
});
