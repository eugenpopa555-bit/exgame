import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DASH, DASH_GOAL, DASH_PRIZE, createDash, replayDash, stepDash, validDashEvents, type DashEvent } from '@/game/dash/sim';

/** A careful player: leaves a blocked lane for a free one in time and jumps the logs. */
function carefulRun(seed: number) {
  const s = createDash(seed), events: DashEvent[] = [];
  while (!s.dead && !s.won) {
    let rowZ = -1, log = false; const blocked = [false, false, false];
    for (const it of s.items) {
      if (it.gone || it.kind === 2 || it.kind === 3 || it.z + DASH.block < s.dist) continue;
      if (rowZ < 0) rowZ = it.z;
      if (it.z !== rowZ) break;
      if (it.kind === 1) log = true; else blocked[it.lane] = true;
    }
    let move: -1 | 0 | 1 = 0, jump = false;
    if (rowZ >= 0 && rowZ - s.dist < 260) {
      if (log) jump = s.air === 0 && rowZ - s.dist < DASH.block + s.speed * 6;
      else if (blocked[s.lane]) move = s.lane > 0 && !blocked[s.lane - 1] ? -1 : 1;
    }
    if (move) events.push([s.tick + 1, move < 0 ? 1 : 2]);
    if (jump) events.push([s.tick + 1, 3]);
    stepDash(s, move, jump);
  }
  return { s, events };
}

describe('EX PENGUIN DASH rules', () => {
  it('pays 210 diamonds at 15,000 points', () => { expect(DASH_GOAL).toBe(15_000); expect(DASH_PRIZE).toBe(210); });
  it('a player who never steers loses the three hearts early and wins nothing', () => {
    const run = replayDash(5, [], 108_000);
    expect(run.dead).toBe(true); expect(run.lives).toBe(0); expect(run.won).toBe(false); expect(run.score).toBeLessThan(1000);
  });
  it('a careful run reaches exactly 15,000 and the replay from the same seed and inputs agrees', () => {
    const { s, events } = carefulRun(1);
    expect(s.won).toBe(true); expect(s.score).toBe(15_000); expect(s.lives).toBeGreaterThan(0);
    const again = replayDash(1, events, s.tick);
    expect({ score: again.score, tick: again.tick, won: again.won }).toEqual({ score: 15_000, tick: s.tick, won: true });
    // The same inputs on another track do not reach the goal, and stopping the claim early only yields the score reached by then.
    expect(replayDash(2, events, s.tick).won).toBe(false);
    expect(replayDash(1, events, 6000).score).toBeLessThan(3000);
  });
  it('every row leaves a free lane next to the previous free lane', () => {
    const s = createDash(9); s.nextZ = 900;
    // Generate a long stretch of track without playing it.
    s.safe = 1e9; s.dist = 150_000; stepDash(s, 0, false);
    const rows = new Map<number, boolean[]>();
    for (const it of s.items) if (it.kind === 0 || it.kind === 4) { const r = rows.get(it.z) ?? [false, false, false]; r[it.lane] = true; rows.set(it.z, r); }
    expect(rows.size).toBeGreaterThan(3);
    // Lanes a player could be standing in after each row, moving at most one lane between rows.
    let reach = [0, 1, 2];
    for (const r of rows.values()) {
      reach = [0, 1, 2].filter((l) => !r[l] && reach.some((p) => Math.abs(l - p) <= 1));
      expect(reach.length).toBeGreaterThan(0);
    }
  });
  it('reaches full speed by 55% of the track and still leaves at least a third of a second between rows', () => {
    const s = createDash(11);
    s.safe = 1e9; s.dist = DASH_GOAL * DASH.unitsPerPoint * 0.55; stepDash(s, 0, false);
    expect(s.speed).toBe(DASH.topSpeed);
    const zs = [...new Set(s.items.filter((it) => it.kind === 0 || it.kind === 1 || it.kind === 4).map((it) => it.z))].filter((z) => z > s.dist);
    expect(zs.length).toBeGreaterThan(3);
    for (let i = 1; i < zs.length; i++) expect((zs[i]! - zs[i - 1]!) / DASH.topSpeed).toBeGreaterThanOrEqual(20);
  });
  it('a crash costs one heart, protects for a moment, and the third crash ends the run', () => {
    const s = createDash(3);
    const snowman = () => { s.items.unshift({ id: 9000 + s.tick, z: s.dist + 10, lane: s.lane, kind: 0, gone: false }); stepDash(s, 0, false); };
    snowman(); expect(s.lives).toBe(2); expect(s.safe).toBeGreaterThan(0); expect(s.dead).toBe(false);
    snowman(); expect(s.lives).toBe(2);
    s.safe = 0; snowman(); s.safe = 0; snowman();
    expect(s.lives).toBe(0); expect(s.dead).toBe(true); expect(s.won).toBe(false);
  });
  it('an ice log is cleared only by jumping, and a diamond adds 5 points', () => {
    const a = createDash(4), b = createDash(4);
    for (const s of [a, b]) { s.items = [{ id: 1, z: 60, lane: -1, kind: 1, gone: false }, { id: 2, z: 400, lane: 1, kind: 2, gone: false }]; s.nextZ = 1e9; }
    stepDash(b, 0, true);
    for (let i = 0; i < 30; i++) { stepDash(a, 0, false); stepDash(b, 0, false); }
    expect(a.lives).toBe(2); expect(b.lives).toBe(3);
    while (b.dist < 460) stepDash(b, 0, false);
    expect(b.gems).toBe(1); expect(b.bonus).toBe(5);
  });
  it('rejects inputs that are out of order, fractional or unknown', () => {
    expect(validDashEvents([[5, 1], [5, 3], [90, 2]])).toBe(true);
    expect(validDashEvents([[9, 1], [5, 2]])).toBe(false);
    expect(validDashEvents([[1.5, 1]])).toBe(false);
    expect(validDashEvents([[3, 0]])).toBe(false);
    expect(validDashEvents('x')).toBe(false);
  });
});

describe('EX PENGUIN DASH attempts and prize', () => {
  const db = new PGlite();
  const a = '11111111-1111-4111-8111-111111111111', b = '22222222-2222-4222-8222-222222222222';
  const sql = readFileSync('drizzle/migrations/0144_ex_dash_game.sql', 'utf8');
  const start = async () => (await db.query<{ r: { allowed: boolean; id?: string; nextAt?: string | null; closed?: boolean; realPrizes?: boolean } }>('SELECT start_dash() r')).rows[0]!.r;
  const settle = async (who: string, id: string, score: number, ticks: number) => (await db.query<{ r: { score: number; verified: boolean; prize: boolean; test: boolean } }>(`SELECT settle_dash('${who}','${id}',${score},${ticks}) r`)).rows[0]!.r;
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
    await db.exec(sql.slice(sql.indexOf('-- dash:begin'), sql.indexOf('-- dash:end')));
    await db.exec(readFileSync('drizzle/migrations/0146_unlimited_games_pay_every_win.sql', 'utf8'));
  }, 60_000);
  afterAll(() => db.close());
  beforeEach(async () => {
    await db.exec(`RESET ROLE; TRUNCATE dash_sessions, game_prizes, game_schedules; INSERT INTO game_schedules(game) VALUES('ex-dash'); UPDATE profiles SET banned=false; SELECT set_config('test.uid','${a}',false);`);
  });
  const finishedLongAgo = () => db.exec(`UPDATE dash_sessions SET started_at = now() - interval '10 minutes' WHERE finished_at IS NULL`);

  it('pays every verified win while the game is on unlimited, and one per day otherwise', async () => {
    await db.exec(`UPDATE game_schedules SET mode='unlimited'`);
    for (let i = 0; i < 2; i++) {
      await db.exec('SET ROLE authenticated'); const s = await start(); await db.exec('RESET ROLE'); await finishedLongAgo();
      expect((await settle(a, s.id!, 15000, 20000)).prize).toBe(true);
    }
    expect(await prizes()).toHaveLength(2);
    await db.exec(`UPDATE game_schedules SET mode='daily'; UPDATE dash_sessions SET started_at = now() - interval '25 hours', finished_at = now() - interval '25 hours'`);
    await db.exec('SET ROLE authenticated'); const s = await start(); await db.exec('RESET ROLE'); await finishedLongAgo();
    expect((await settle(a, s.id!, 15000, 20000)).prize).toBe(false);
    expect(await prizes()).toHaveLength(2);
  });

  it('allows one attempt per day and tells when the next one opens', async () => {
    await db.exec('SET ROLE authenticated');
    const first = await start();
    expect(first.allowed).toBe(true); expect(first.realPrizes).toBe(true);
    const second = await start();
    expect(second.allowed).toBe(false); expect(second.nextAt).toBeTruthy();
    await db.exec(`RESET ROLE; UPDATE dash_sessions SET started_at = now() - interval '25 hours'; SET ROLE authenticated`);
    expect((await start()).allowed).toBe(true);
  });
  it('15,000 confirmed points add exactly one 210-diamond prize, and repeating the report adds nothing', async () => {
    const s = await start(); await finishedLongAgo();
    expect(await settle(a, s.id!, 15_000, 29_000)).toEqual({ score: 15_000, verified: true, prize: true, test: false });
    expect(await settle(a, s.id!, 15_000, 29_000)).toMatchObject({ prize: true, score: 15_000 });
    expect(await prizes()).toEqual([{ user_id: a, game: 'ex-dash', diamonds: 210, ff_uid: '12345678', status: 'pending' }]);
  });
  it('14,999 points win nothing', async () => {
    const s = await start(); await finishedLongAgo();
    expect(await settle(a, s.id!, 14_999, 29_000)).toMatchObject({ score: 14_999, verified: true, prize: false });
    expect(await prizes()).toEqual([]);
  });
  it('a run reported faster than real time is not counted', async () => {
    const s = await start();
    expect(await settle(a, s.id!, 15_000, 29_000)).toEqual({ score: 0, verified: false, prize: false, test: false });
    expect(await prizes()).toEqual([]);
  });
  it('test mode and blocked accounts receive no prize', async () => {
    await db.exec(`UPDATE game_schedules SET reward_mode='test'`);
    const trial = await start(); await finishedLongAgo();
    expect(await settle(a, trial.id!, 15_000, 29_000)).toMatchObject({ prize: false, test: true });
    await db.exec(`UPDATE game_schedules SET reward_mode='real', mode='unlimited'`);
    const one = await start(); await finishedLongAgo(); expect((await settle(a, one.id!, 15_000, 29_000)).prize).toBe(true);
    await db.exec(`SELECT set_config('test.uid','${b}',false)`);
    const blocked = await start(); await finishedLongAgo();
    await db.exec(`UPDATE profiles SET banned=true WHERE id='${b}'`);
    expect((await settle(b, blocked.id!, 15_000, 29_000)).prize).toBe(false);
    expect((await start()).allowed).toBe(false);
    expect(await prizes()).toHaveLength(1);
  });
  it('players cannot settle a run themselves, use another player\'s run or read it', async () => {
    const s = await start(); await finishedLongAgo();
    await expect(settle(b, s.id!, 15_000, 29_000)).rejects.toThrow('Session unavailable');
    await db.exec('SET ROLE authenticated');
    await expect(settle(a, s.id!, 15_000, 29_000)).rejects.toThrow('permission denied');
    await expect(db.exec(`INSERT INTO dash_sessions(user_id,seed) VALUES('${a}',1)`)).rejects.toThrow('permission denied');
    await db.exec(`SELECT set_config('test.uid','${b}',false)`);
    expect((await db.query('SELECT * FROM dash_sessions')).rows).toEqual([]);
  });
  it('a closed game does not start', async () => {
    await db.exec(`UPDATE game_schedules SET open=false`);
    expect(await start()).toMatchObject({ allowed: false, closed: true });
  });
});
