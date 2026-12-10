import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { JUMP, JUMP_GOAL, JUMP_PRIZE, createJump, replayJump, stepJump, validJumpEvents, type JumpEvent, type JumpState } from '@/game/jump/sim';

const clone = (s: JumpState): JumpState => ({ ...s, platforms: s.platforms.map((p) => ({ ...p })), drops: s.drops.map((o) => ({ ...o })) });
/** Steers toward the next real step above, or the highest one below while falling. */
function aim(s: JumpState): -1 | 0 | 1 {
  let goal: { x: number; y: number } | null = null;
  for (const p of s.platforms) if (!p.gone && p.kind !== 2 && p.y > s.y + 8 && (!goal || p.y < goal.y)) goal = p;
  if (s.vy < 0) { let below: { x: number; y: number } | null = null; for (const p of s.platforms) if (!p.gone && p.kind !== 2 && p.y <= s.y && p.y >= s.cam && (!below || p.y > below.y)) below = p; if (below) goal = below; }
  if (!goal) return 0;
  let dx = goal.x - s.x; if (dx > JUMP.width / 2) dx -= JUMP.width; if (dx < -JUMP.width / 2) dx += JUMP.width;
  return dx > 8 ? 1 : dx < -8 ? -1 : 0;
}
/** A careful player: tries each steering choice a little ahead and keeps the one that climbs and survives. */
function carefulRun(seed: number) {
  const s = createJump(seed), events: JumpEvent[] = [];
  let held: -1 | 0 | 1 = 0;
  while (!s.dead && !s.won) {
    let pick: [-1 | 0 | 1, boolean] = [aim(s), false], best = -Infinity;
    for (const [d, j] of [[aim(s), false], [-1, false], [0, false], [1, false], [aim(s), true]] as [-1 | 0 | 1, boolean][]) {
      const c = clone(s);
      for (let k = 0; k < 6 && !c.dead && !c.won; k++) stepJump(c, d, j && k === 0);
      for (let k = 0; k < 200 && !c.dead && !c.won; k++) stepJump(c, aim(c), false);
      const value = (c.dead ? -1e6 : 0) + c.top + (c.spare ? 150 : 0) - (j ? 60 : 0);
      if (value > best) { best = value; pick = [d, j]; }
    }
    for (let k = 0; k < 6 && !s.dead && !s.won; k++) {
      if (pick[0] !== held) { held = pick[0]; events.push([s.tick + 1, held === -1 ? 1 : held === 1 ? 2 : 0]); }
      const j = pick[1] && k === 0; if (j) events.push([s.tick + 1, 3]);
      stepJump(s, pick[0], j);
    }
  }
  return { s, events };
}

describe('EX FLAME JUMP rules', () => {
  it('pays 310 diamonds at 20,000 points', () => { expect(JUMP_GOAL).toBe(20_000); expect(JUMP_PRIZE).toBe(310); });
  it('a player who never steers stays near the bottom and wins nothing', () => {
    const run = replayJump(42, [], 20_000);
    expect(run.won).toBe(false); expect(run.score).toBeLessThan(300);
  });
  it('a careful climb reaches exactly 20,000 and the replay from the same seed and inputs agrees', () => {
    const { s, events } = carefulRun(1);
    expect(s.won).toBe(true); expect(s.score).toBe(20_000);
    const again = replayJump(1, events, s.tick);
    expect({ score: again.score, tick: again.tick, won: again.won }).toEqual({ score: 20_000, tick: s.tick, won: true });
    // The same inputs on another seed, or a longer claimed run without them, do not reach the goal.
    expect(replayJump(2, events, s.tick).won).toBe(false);
    expect(replayJump(1, [], 108_000).won).toBe(false);
    // Stopping the claim early only yields the score reached by then.
    expect(replayJump(1, events, 6000).score).toBeLessThan(6000);
  }, 60_000);
  it('the second jump works once per bounce', () => {
    const s = createJump(7);
    for (let i = 0; i < 20; i++) stepJump(s, null, false);
    const before = s.vy; stepJump(s, null, true);
    expect(s.vy).toBeGreaterThan(before); expect(s.spare).toBe(false);
    const after = s.vy; stepJump(s, null, true);
    expect(s.vy).toBeLessThan(after);
  });
  it('falling below the screen ends the climb', () => {
    const s = createJump(3);
    s.y = s.cam - 1; s.vy = -1; stepJump(s, null, false);
    expect(s.dead).toBe(true); expect(s.won).toBe(false);
  });
  it('rejects inputs that are out of order, fractional or unknown', () => {
    expect(validJumpEvents([[5, 1], [5, 3], [90, 0], [91, 2]])).toBe(true);
    expect(validJumpEvents([[9, 1], [5, 0]])).toBe(false);
    expect(validJumpEvents([[1.5, 1]])).toBe(false);
    expect(validJumpEvents([[3, 4]])).toBe(false);
    expect(validJumpEvents('x')).toBe(false);
  });
});

describe('EX FLAME JUMP attempts and prize', () => {
  const db = new PGlite();
  const a = '11111111-1111-4111-8111-111111111111', b = '22222222-2222-4222-8222-222222222222';
  const sql = readFileSync('drizzle/migrations/0143_ex_jump_game.sql', 'utf8');
  const start = async () => (await db.query<{ r: { allowed: boolean; id?: string; nextAt?: string | null; closed?: boolean; realPrizes?: boolean } }>('SELECT start_jump() r')).rows[0]!.r;
  const settle = async (who: string, id: string, score: number, ticks: number) => (await db.query<{ r: { score: number; verified: boolean; prize: boolean; test: boolean } }>(`SELECT settle_jump('${who}','${id}',${score},${ticks}) r`)).rows[0]!.r;
  const prizes = async () => (await db.query('SELECT user_id,game,diamonds,ff_uid,status FROM game_prizes')).rows;
  beforeAll(async () => {
    await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role; CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$; GRANT USAGE ON SCHEMA auth TO authenticated;
      CREATE TABLE profiles(id uuid PRIMARY KEY, ff_uid text, ff_nickname text, banned boolean NOT NULL DEFAULT false); GRANT SELECT ON profiles TO authenticated;
      CREATE TABLE game_schedules(game text PRIMARY KEY, open boolean NOT NULL DEFAULT true, mode text NOT NULL DEFAULT 'daily', reward_mode text NOT NULL DEFAULT 'real');
      CREATE TABLE game_prizes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, game text, source_key text UNIQUE, diamonds integer, prize_label text, ff_uid text, nickname text, status text DEFAULT 'pending', wallet_banked boolean DEFAULT false, created_at timestamptz DEFAULT now());
      CREATE FUNCTION game_is_open(_game text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT coalesce((SELECT open FROM public.game_schedules WHERE game=_game),false) $$;
      CREATE FUNCTION game_is_unlimited(_game text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT coalesce((SELECT mode='unlimited' FROM public.game_schedules WHERE game=_game),false) $$;
      CREATE FUNCTION game_has_real_prizes(_game text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT coalesce((SELECT reward_mode='real' FROM public.game_schedules WHERE game=_game),false) $$;
      INSERT INTO profiles VALUES('${a}','12345678','Ana',false),('${b}','87654321','Boris',false);`);
    await db.exec(sql.slice(sql.indexOf('-- jump:begin'), sql.indexOf('-- jump:end')));
  });
  afterAll(() => db.close());
  beforeEach(async () => {
    await db.exec(`RESET ROLE; TRUNCATE jump_sessions, game_prizes, game_schedules; INSERT INTO game_schedules(game) VALUES('ex-jump'); UPDATE profiles SET banned=false; SELECT set_config('test.uid','${a}',false);`);
  });
  const finishedLongAgo = () => db.exec(`UPDATE jump_sessions SET started_at = now() - interval '10 minutes' WHERE finished_at IS NULL`);

  it('allows one attempt per day and tells when the next one opens', async () => {
    await db.exec('SET ROLE authenticated');
    const first = await start();
    expect(first.allowed).toBe(true); expect(first.realPrizes).toBe(true);
    const second = await start();
    expect(second.allowed).toBe(false); expect(second.nextAt).toBeTruthy();
    await db.exec(`RESET ROLE; UPDATE jump_sessions SET started_at = now() - interval '25 hours'; SET ROLE authenticated`);
    expect((await start()).allowed).toBe(true);
  });
  it('20,000 confirmed points add exactly one 310-diamond prize, and repeating the report adds nothing', async () => {
    const s = await start(); await finishedLongAgo();
    expect(await settle(a, s.id!, 20_000, 33_000)).toEqual({ score: 20_000, verified: true, prize: true, test: false });
    expect(await settle(a, s.id!, 20_000, 33_000)).toMatchObject({ prize: true, score: 20_000 });
    expect(await prizes()).toEqual([{ user_id: a, game: 'ex-jump', diamonds: 310, ff_uid: '12345678', status: 'pending' }]);
  });
  it('19,999 points win nothing', async () => {
    const s = await start(); await finishedLongAgo();
    expect(await settle(a, s.id!, 19_999, 33_000)).toMatchObject({ score: 19_999, verified: true, prize: false });
    expect(await prizes()).toEqual([]);
  });
  it('a run reported faster than real time is not counted', async () => {
    const s = await start();
    expect(await settle(a, s.id!, 20_000, 33_000)).toEqual({ score: 0, verified: false, prize: false, test: false });
    expect(await prizes()).toEqual([]);
  });
  it('test mode, a second win inside 24 hours and blocked accounts receive no prize', async () => {
    await db.exec(`UPDATE game_schedules SET reward_mode='test'`);
    const trial = await start(); await finishedLongAgo();
    expect(await settle(a, trial.id!, 20_000, 33_000)).toMatchObject({ prize: false, test: true });
    await db.exec(`UPDATE game_schedules SET reward_mode='real', mode='unlimited'`);
    const one = await start(); await finishedLongAgo(); expect((await settle(a, one.id!, 20_000, 33_000)).prize).toBe(true);
    const two = await start(); await finishedLongAgo(); expect((await settle(a, two.id!, 20_000, 33_000)).prize).toBe(false);
    await db.exec(`SELECT set_config('test.uid','${b}',false)`);
    const blocked = await start(); await finishedLongAgo();
    await db.exec(`UPDATE profiles SET banned=true WHERE id='${b}'`);
    expect((await settle(b, blocked.id!, 20_000, 33_000)).prize).toBe(false);
    expect((await start()).allowed).toBe(false);
    expect(await prizes()).toHaveLength(1);
  });
  it('players cannot settle a run themselves, use another player\'s run or read it', async () => {
    const s = await start(); await finishedLongAgo();
    await expect(settle(b, s.id!, 20_000, 33_000)).rejects.toThrow('Session unavailable');
    await db.exec('SET ROLE authenticated');
    await expect(settle(a, s.id!, 20_000, 33_000)).rejects.toThrow('permission denied');
    await expect(db.exec(`INSERT INTO jump_sessions(user_id,seed) VALUES('${a}',1)`)).rejects.toThrow('permission denied');
    await db.exec(`SELECT set_config('test.uid','${b}',false)`);
    expect((await db.query('SELECT * FROM jump_sessions')).rows).toEqual([]);
  });
  it('a closed game does not start', async () => {
    await db.exec(`UPDATE game_schedules SET open=false`);
    expect(await start()).toMatchObject({ allowed: false, closed: true });
  });
});
