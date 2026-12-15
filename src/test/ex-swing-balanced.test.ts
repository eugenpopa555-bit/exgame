import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { BALANCED_SWING, EXTREME_SWING, SWING_GOAL, SWING_PRIZE, SWING_RULES, createSwing, replaySwing, stepSwing, swingRules, swingTarget, type SwingEvent } from '@/game/swing/sim';

const quiet = (version: number) => {
  const s = createSwing(-12, version);
  s.items = []; s.nextX = 1e12;
  return s;
};
const item = (id: number, x: number, y: number, kind: 0 | 1 | 2 | 4, hp = 0) => ({ id, x, y, base: y, kind, hp, gone: false });

describe('Dragon Swing: a little easier, not automatic wins', () => {
  it('new rules retain two hearts, the target and the prize', () => {
    expect(SWING_RULES).toBe(3);
    expect(createSwing(-12, SWING_RULES).lives).toBe(2);
    expect(SWING_GOAL).toBe(15_000); expect(SWING_PRIZE).toBe(210);
    expect(swingRules(createSwing(-12, 2))).toEqual(EXTREME_SWING);
    expect(swingRules(createSwing(-12, 3))).toEqual(BALANCED_SWING);
  });
  it('the rope reaches slightly further without changing old attempts', () => {
    const old = quiet(2), current = quiet(3);
    for (const s of [old, current]) s.items = [item(1, 390, 660, 0)];
    expect(swingTarget(old)).toBeNull();
    expect(swingTarget(current)?.id).toBe(1);
    stepSwing(current, true); expect(current.hook).toBe(1);
  });
  it('cracked crystals allow 0.7 seconds instead of 0.6 seconds', () => {
    for (const version of [2, 3]) {
      const s = quiet(version), ticks = version === 2 ? 36 : 42;
      s.items = [item(1, 200, 700, 1, swingRules(s).crackTicks)];
      for (let t = 0; t < ticks - 1; t++) stepSwing(s, true);
      expect(s.items[0]?.gone).toBe(false);
      stepSwing(s, true); expect(s.items[0]?.gone).toBe(true);
    }
  });
  it('a hit gives ten extra protection ticks and mines have a slightly smaller collision radius', () => {
    for (const version of [2, 3]) {
      const s = quiet(version);
      s.items = [item(1, s.x + s.vx, s.y + s.vy, 4)];
      stepSwing(s, false);
      expect(s.lives).toBe(1); expect(s.safe).toBe(version === 2 ? 25 : 35);
      const edge = quiet(version);
      edge.items = [item(1, edge.x + edge.vx + 51, edge.y + edge.vy, 4)];
      stepSwing(edge, false);
      expect(edge.lives).toBe(version === 2 ? 1 : 2);
    }
  });
  it('fury starts at 30 gems and lasts two seconds, while version two remains unchanged', () => {
    for (const version of [2, 3]) {
      const s = quiet(version); s.charge = 29;
      s.items = [item(1, s.x + s.vx, s.y + s.vy, 2)];
      stepSwing(s, false);
      expect(s.fury).toBe(version === 2 ? 0 : 120);
      expect(s.charge).toBe(version === 2 ? 30 : 0);
    }
  });
  it('new recorded play matches server replay and blind holding still cannot win', () => {
    for (let seed = -1; seed >= -10; seed--) {
      const events: SwingEvent[] = [[1, 1], [70, 0], [100, 1]];
      const s = createSwing(seed, 3);
      for (let t = 1; t <= 4000 && !s.dead && !s.won; t++) stepSwing(s, t < 70 || t >= 100);
      expect(replaySwing(seed, events, s.tick, 3)).toEqual(s);
      expect(replaySwing(seed, [[1, 1]], 10000, 3).won).toBe(false);
    }
  });
  it('allows the new stored version without rewriting old rows or other games', async () => {
    const db = new PGlite();
    try {
      await db.exec('CREATE TABLE swing_sessions(id integer PRIMARY KEY, rules_version integer DEFAULT 2 CHECK (rules_version IN (0,2))); INSERT INTO swing_sessions VALUES(1,0),(2,2);');
      await db.exec(readFileSync('drizzle/migrations/0191_swing_slightly_easier_version.sql', 'utf8'));
      await db.exec('INSERT INTO swing_sessions VALUES(3,3);');
      expect((await db.query('SELECT rules_version FROM swing_sessions ORDER BY id')).rows).toEqual([{ rules_version: 0 }, { rules_version: 2 }, { rules_version: 3 }]);
      await expect(db.exec('INSERT INTO swing_sessions VALUES(4,4)')).rejects.toThrow();
    } finally { await db.close(); }
  });
});