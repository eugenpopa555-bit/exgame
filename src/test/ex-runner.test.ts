import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RUNNER_GOAL, RUNNER_PRIZE, createRunner, replayRunner, stepRunner, validRunnerEvents, type RunnerEvent, type RunnerState } from '@/game/runner/sim';

const clone = (s: RunnerState): RunnerState => ({ ...s, obstacles: s.obstacles.map((o) => ({ ...o })) });
type Act = 'wait' | 'hop' | 'jump';
/** A careful player: looks a little ahead and picks a wait, a short hop or a full jump that survives. */
function plan(s: RunnerState, horizon: number): Act[] | null {
  if (s.dead) return null;
  if (s.won || horizon <= 0) return [];
  const waited = clone(s); stepRunner(waited, false, false);
  const rest = plan(waited, horizon - 1);
  if (rest) return ['wait', ...rest];
  for (const act of ['hop', 'jump'] as const) {
    const c = clone(s); let n = 1;
    stepRunner(c, true, act === 'hop');
    while (c.air && !c.dead && !c.won) { stepRunner(c, false, false); n += 1; }
    c.held = false;
    const after = plan(c, horizon - n);
    if (after) return [act, ...after];
  }
  return null;
}
function carefulRun(seed: number) {
  const s = createRunner(seed), events: RunnerEvent[] = [];
  while (!s.dead && !s.won) {
    const act = plan(s, 70)?.[0] ?? 'wait';
    if (act === 'wait') { stepRunner(s, false, false); continue; }
    events.push([s.tick + 1, 1]); if (act === 'hop') events.push([s.tick + 1, 0]);
    stepRunner(s, true, act === 'hop');
    while (s.air && !s.dead && !s.won) stepRunner(s, false, false);
    if (act === 'jump' && !s.dead && !s.won) { events.push([s.tick + 1, 0]); stepRunner(s, false, true); }
  }
  return { s, events };
}

describe('EX RUNNER rules', () => {
  it('pays 110 diamonds at 10,000 points', () => { expect(RUNNER_GOAL).toBe(10_000); expect(RUNNER_PRIZE).toBe(110); });
  it('a player who never jumps crashes into the first crystal', () => {
    const run = replayRunner(42, [], 60_000);
    expect(run.dead).toBe(true); expect(run.won).toBe(false); expect(run.score).toBeLessThan(100);
  });
  it('a careful run reaches exactly 10,000 and the replay from the same seed and taps agrees', () => {
    const { s, events } = carefulRun(2026);
    expect(s.won).toBe(true); expect(s.score).toBe(10_000);
    const again = replayRunner(2026, events, s.tick);
    expect({ score: again.score, tick: again.tick, won: again.won }).toEqual({ score: 10_000, tick: s.tick, won: true });
    // The same taps on another seed, or a longer claimed run without the taps, do not reach the goal.
    expect(replayRunner(2027, events, s.tick).won).toBe(false);
    expect(replayRunner(2026, [], 60_000).won).toBe(false);
    // Stopping the claim early only yields the score reached by then.
    expect(replayRunner(2026, events, 6000).score).toBeLessThan(2000);
  });
  it('rejects taps that are out of order, fractional or not a press/release', () => {
    expect(validRunnerEvents([[5, 1], [5, 0], [90, 1]])).toBe(true);
    expect(validRunnerEvents([[9, 1], [5, 0]])).toBe(false);
    expect(validRunnerEvents([[1.5, 1]])).toBe(false);
    expect(validRunnerEvents([[3, 2]])).toBe(false);
    expect(validRunnerEvents('x')).toBe(false);
  });
});

describe('EX RUNNER attempts and prize', () => {
  const db = new PGlite();
  const a = '11111111-1111-4111-8111-111111111111', b = '22222222-2222-4222-8222-222222222222';
  const sql = readFileSync('drizzle/migrations/0142_ex_runner_game.sql', 'utf8');
  const start = async () => (await db.query<{ r: { allowed: boolean; id?: string; nextAt?: string | null; closed?: boolean; realPrizes?: boolean } }>('SELECT start_runner() r')).rows[0]!.r;
  const settle = async (who: string, id: string, score: number, ticks: number) => (await db.query<{ r: { score: number; verified: boolean; prize: boolean; test: boolean } }>(`SELECT settle_runner('${who}','${id}',${score},${ticks}) r`)).rows[0]!.r;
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
    await db.exec(sql.slice(sql.indexOf('-- runner:begin'), sql.indexOf('-- runner:end')));
  });
  afterAll(() => db.close());
  beforeEach(async () => {
    await db.exec(`RESET ROLE; TRUNCATE runner_sessions, game_prizes, game_schedules; INSERT INTO game_schedules(game) VALUES('ex-runner'); UPDATE profiles SET banned=false; SELECT set_config('test.uid','${a}',false);`);
  });
  const finishedLongAgo = () => db.exec(`UPDATE runner_sessions SET started_at = now() - interval '11 minutes' WHERE finished_at IS NULL`);

  it('allows one attempt per day and tells when the next one opens', async () => {
    await db.exec('SET ROLE authenticated');
    const first = await start();
    expect(first.allowed).toBe(true); expect(first.realPrizes).toBe(true);
    const second = await start();
    expect(second.allowed).toBe(false); expect(second.nextAt).toBeTruthy();
    await db.exec(`RESET ROLE; UPDATE runner_sessions SET started_at = now() - interval '25 hours'; SET ROLE authenticated`);
    expect((await start()).allowed).toBe(true);
  });
  it('10,000 confirmed points add exactly one 110-diamond prize, and repeating the report adds nothing', async () => {
    const s = await start(); await finishedLongAgo();
    expect(await settle(a, s.id!, 10_000, 35_375)).toEqual({ score: 10_000, verified: true, prize: true, test: false });
    expect(await settle(a, s.id!, 10_000, 35_375)).toMatchObject({ prize: true, score: 10_000 });
    expect(await prizes()).toEqual([{ user_id: a, game: 'ex-runner', diamonds: 110, ff_uid: '12345678', status: 'pending' }]);
  });
  it('9,999 points win nothing', async () => {
    const s = await start(); await finishedLongAgo();
    expect(await settle(a, s.id!, 9_999, 35_000)).toMatchObject({ score: 9_999, verified: true, prize: false });
    expect(await prizes()).toEqual([]);
  });
  it('a run reported faster than real time is not counted', async () => {
    const s = await start();
    expect(await settle(a, s.id!, 10_000, 35_375)).toEqual({ score: 0, verified: false, prize: false, test: false });
    expect(await prizes()).toEqual([]);
  });
  it('test mode, a second win inside 24 hours and blocked accounts receive no prize', async () => {
    await db.exec(`UPDATE game_schedules SET reward_mode='test'`);
    const trial = await start(); await finishedLongAgo();
    expect(await settle(a, trial.id!, 10_000, 35_375)).toMatchObject({ prize: false, test: true });
    await db.exec(`UPDATE game_schedules SET reward_mode='real', mode='unlimited'`);
    const one = await start(); await finishedLongAgo(); expect((await settle(a, one.id!, 10_000, 35_375)).prize).toBe(true);
    const two = await start(); await finishedLongAgo(); expect((await settle(a, two.id!, 10_000, 35_375)).prize).toBe(false);
    await db.exec(`SELECT set_config('test.uid','${b}',false)`);
    const blocked = await start(); await finishedLongAgo();
    await db.exec(`UPDATE profiles SET banned=true WHERE id='${b}'`);
    expect((await settle(b, blocked.id!, 10_000, 35_375)).prize).toBe(false);
    expect((await start()).allowed).toBe(false);
    expect(await prizes()).toHaveLength(1);
  });
  it('players cannot settle a run themselves, use another player\'s run or read it', async () => {
    const s = await start(); await finishedLongAgo();
    await expect(settle(b, s.id!, 10_000, 35_375)).rejects.toThrow('Session unavailable');
    await db.exec('SET ROLE authenticated');
    await expect(settle(a, s.id!, 10_000, 35_375)).rejects.toThrow('permission denied');
    await expect(db.exec(`INSERT INTO runner_sessions(user_id,seed) VALUES('${a}',1)`)).rejects.toThrow('permission denied');
    await db.exec(`SELECT set_config('test.uid','${b}',false)`);
    expect((await db.query('SELECT * FROM runner_sessions')).rows).toEqual([]);
  });
  it('a closed game does not start', async () => {
    await db.exec(`UPDATE game_schedules SET open=false`);
    expect(await start()).toMatchObject({ allowed: false, closed: true });
  });
});
