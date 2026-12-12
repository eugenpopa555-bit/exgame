import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SWING, SWING_GOAL, SWING_PRIZE, hardSwingSeed, createSwing, replaySwing, stepSwing, swingTarget, validSwingEvents, type SwingEvent, type SwingState } from '@/game/swing/sim';

const clone = (s: SwingState): SwingState => ({ ...s, items: s.items.map((i) => ({ ...i })) });
/** Holds while falling toward a crystal ahead and lets go on the way up past it. */
function plan(s: SwingState): boolean {
  if (s.hook) { const a = s.items.find((i) => i.id === s.hook); return !!a && !(s.vy > 0 && s.x > a.x + s.len * 0.45); }
  const t = swingTarget(s);
  return !!t && t.x > s.x + 10 && (s.vy < 0 || s.y < 330);
}
function cost(from: SwingState, first: boolean) {
  const s = clone(from), lives = s.lives;
  for (let i = 0; i < 150 && !s.dead; i++) stepSwing(s, i < 6 ? first : plan(s));
  return (lives - s.lives) * 1e6 - s.far;
}
/** A careful player: the plan above, changed only when looking ahead shows it would cost a heart. */
function carefulRun(seed: number) {
  const s = createSwing(seed), events: SwingEvent[] = [];
  let hold = false;
  while (!s.dead && !s.won) {
    let want = plan(s);
    if (s.tick % 3 === 0 && s.fury === 0 && cost(s, !want) < cost(s, want) - 5e5) want = !want;
    if (want !== hold) { hold = want; events.push([s.tick + 1, hold ? 1 : 0]); }
    stepSwing(s, hold);
  }
  return { s, events };
}
const quiet = (seed: number) => { const s = createSwing(hardSwingSeed(seed)); s.items = []; s.nextX = 1e12; return s; };
const thing = (x: number, y: number, kind: 0 | 1 | 2 | 3 | 4 | 5, id: number) => ({ id, x, y, base: y, kind, hp: SWING.crackTicks, gone: false });

describe('EX DRAGON SWING rules', () => {
  it('pays 210 diamonds at 15,000 points', () => { expect(SWING_GOAL).toBe(15_000); expect(SWING_PRIZE).toBe(210); });
  it('a player who never touches the screen falls three times and wins nothing', () => {
    const run = replaySwing(5, [], 108_000);
    expect(run.dead).toBe(true); expect(run.lives).toBe(0); expect(run.won).toBe(false); expect(run.score).toBeLessThan(1000);
  });
  it('a legacy careful run still reaches exactly 15,000 and the replay from the same seed and inputs agrees', () => {
    const { s, events } = carefulRun(1);
    expect(s.won).toBe(true); expect(s.score).toBe(15_000); expect(s.lives).toBeGreaterThan(0);
    const again = replaySwing(1, events, s.tick);
    expect({ score: again.score, tick: again.tick, won: again.won }).toEqual({ score: 15_000, tick: s.tick, won: true });
    // The same inputs on another sky do not reach the goal, and stopping the claim early only yields the score reached by then.
    expect(replaySwing(2, events, s.tick).won).toBe(false);
    expect(replaySwing(1, events, 6000).score).toBeLessThan(5000);
  }, 60_000);
  it('new server seeds select hard rules while existing seeds retain the original rules', () => {
    expect(hardSwingSeed(0)).toBe(-1);
    expect(hardSwingSeed(2147483646)).toBe(-2147483647);
    expect(hardSwingSeed(-123)).toBe(-123);
    expect(createSwing(123).hard).toBe(false);
    expect(createSwing(hardSwingSeed(123)).hard).toBe(true);
    const s = quiet(12); s.charge = 14;
    s.items.push(thing(s.x + s.vx, s.y + s.vy, 2, 50));
    stepSwing(s, false);
    expect(s.fury).toBe(0);
    expect(s.charge).toBe(15);
  });
  it('hard skies have substantially more mines and unstable anchors, with a clear opening', () => {
    const count = (hard: boolean) => {
      const s = createSwing(123); s.hard = hard;
      s.items = []; s.nextX = 240;
      let mines = 0, unstable = 0, anchors = 0;
      for (let x = 0; x < 180000; x += 1500) {
        s.far = x; stepSwing(s, false);
        for (const i of s.items) {
          if (i.kind === 4) mines++;
          if (i.kind === 1 || i.kind === 5) unstable++;
          if (i.kind === 0 || i.kind === 1 || i.kind === 5) anchors++;
        }
        s.items = [];
      }
      return { mines, unstable, anchors };
    };
    const old = count(false), hard = count(true);
    expect(hard.mines).toBeGreaterThan(old.mines * 1.7);
    expect(hard.unstable / hard.anchors).toBeGreaterThan(old.unstable / old.anchors * 1.5);
    for (let seed = 0; seed < 20; seed++) {
      const s = createSwing(hardSwingSeed(seed));
      expect(s.items.some(i => i.kind === 4)).toBe(false);
      expect(swingTarget(s)).not.toBeNull();
    }
  });
  it('hard protection lasts 0.75 seconds and a held cracked anchor breaks in 0.8 seconds', () => {
    expect(SWING.safeTicks).toBe(45);
    const s = quiet(8); s.items = [thing(200, 700, 1, 1)];
    for (let i = 0; i < 47; i++) stepSwing(s, true);
    expect(s.items[0]?.gone).toBe(false);
    stepSwing(s, true);
    expect(s.items[0]?.gone).toBe(true);
  });
  it('hard recorded play remains deterministic and blind holding cannot win', () => {
    for (let seed = 0; seed < 10; seed++) {
      const run = replaySwing(hardSwingSeed(seed), [[1, 1]], 10000);
      expect(run.won).toBe(false);
      const again = replaySwing(hardSwingSeed(seed), [[1, 1]], 10000);
      expect(again).toEqual(run);
    }
  });
  it('holding hooks the crystal ahead and keeps the dragon within the rope; letting go frees it', () => {
    const s = quiet(3); s.items = [thing(200, 700, 0, 1)];
    stepSwing(s, true);
    expect(s.hook).toBe(1); expect(s.hit).toBe(3);
    for (let i = 0; i < 200; i++) {
      stepSwing(s, true);
      const dx = s.x - 200, dy = s.y - 700;
      expect(Math.sqrt(dx * dx + dy * dy)).toBeLessThanOrEqual(s.len + 0.001);
    }
    expect(s.lives).toBe(3);
    stepSwing(s, false);
    expect(s.hook).toBe(0);
  });
  it('a crystal out of reach is not hooked', () => {
    const s = quiet(3); s.items = [thing(SWING.reach + 60, 520, 0, 1)];
    stepSwing(s, true);
    expect(s.hook).toBe(0);
  });
  it('falling into the abyss costs one heart and empties the fury charge; the third fall ends the run', () => {
    const s = quiet(4); s.charge = 9;
    const fall = () => { s.y = 1; s.vy = -5; s.safe = 0; stepSwing(s, false); };
    fall(); expect(s.lives).toBe(2); expect(s.charge).toBe(0); expect(s.dead).toBe(false); expect(s.y).toBeGreaterThan(0);
    fall(); fall();
    expect(s.lives).toBe(0); expect(s.dead).toBe(true); expect(s.won).toBe(false);
  });
  it('a mine costs one heart and protects for a moment', () => {
    const s = quiet(6);
    const mine = () => { s.items.push(thing(s.x + s.vx, s.y + s.vy, 4, 100 + s.tick)); stepSwing(s, false); };
    mine(); expect(s.lives).toBe(2); expect(s.safe).toBeGreaterThan(0);
    mine(); expect(s.lives).toBe(2);
  });
  it('a diamond adds 5 points, and the 25th diamond in a row starts the fury that smashes mines', () => {
    const s = quiet(7); s.charge = SWING.furyNeed - 1;
    s.items.push(thing(s.x + s.vx, s.y + s.vy, 2, 50));
    stepSwing(s, false);
    expect(s.gems).toBe(1); expect(s.bonus).toBe(5); expect(s.fury).toBe(SWING.furyTicks); expect(s.charge).toBe(0);
    s.items.push(thing(s.x + SWING.furySpeed, s.y, 4, 51));
    stepSwing(s, false);
    expect(s.lives).toBe(3); expect(s.bonus).toBe(15);
    const before = s.x;
    for (let i = 0; i < SWING.furyTicks; i++) stepSwing(s, false);
    expect(s.fury).toBe(0); expect(s.x - before).toBeGreaterThan(SWING.furySpeed * (SWING.furyTicks - 5));
  });
  it('a cracked crystal breaks after its time and drops the dragon', () => {
    const s = quiet(8); s.items = [thing(200, 700, 1, 1)];
    for (let i = 0; i < SWING.crackTicks; i++) stepSwing(s, true);
    expect(s.items[0]?.gone).toBe(true); expect(s.hook).toBe(0);
  });
  it('rejects inputs that are out of order, fractional or unknown', () => {
    expect(validSwingEvents([[5, 1], [9, 0], [90, 1]])).toBe(true);
    expect(validSwingEvents([[9, 1], [5, 0]])).toBe(false);
    expect(validSwingEvents([[1.5, 1]])).toBe(false);
    expect(validSwingEvents([[3, 2]])).toBe(false);
    expect(validSwingEvents('x')).toBe(false);
  });
});

describe('EX DRAGON SWING attempts and prize', () => {
  const db = new PGlite();
  const a = '11111111-1111-4111-8111-111111111111', b = '22222222-2222-4222-8222-222222222222';
  const sql = readFileSync('drizzle/migrations/0145_ex_swing_game.sql', 'utf8');
  const start = async () => (await db.query<{ r: { allowed: boolean; id?: string; nextAt?: string | null; closed?: boolean; realPrizes?: boolean } }>('SELECT start_swing() r')).rows[0]!.r;
  const settle = async (who: string, id: string, score: number, ticks: number) => (await db.query<{ r: { score: number; verified: boolean; prize: boolean; test: boolean } }>(`SELECT settle_swing('${who}','${id}',${score},${ticks}) r`)).rows[0]!.r;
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
    await db.exec(sql.slice(sql.indexOf('-- swing:begin'), sql.indexOf('-- swing:end')));
  }, 60_000);
  afterAll(() => db.close());
  beforeEach(async () => {
    await db.exec(`RESET ROLE; TRUNCATE swing_sessions, game_prizes, game_schedules; INSERT INTO game_schedules(game) VALUES('ex-swing'); UPDATE profiles SET banned=false; SELECT set_config('test.uid','${a}',false);`);
  });
  const finishedLongAgo = () => db.exec(`UPDATE swing_sessions SET started_at = now() - interval '10 minutes' WHERE finished_at IS NULL`);

  it('allows one attempt per day and tells when the next one opens', async () => {
    await db.exec('SET ROLE authenticated');
    const first = await start();
    expect(first.allowed).toBe(true); expect(first.realPrizes).toBe(true);
    const second = await start();
    expect(second.allowed).toBe(false); expect(second.nextAt).toBeTruthy();
    await db.exec(`RESET ROLE; UPDATE swing_sessions SET started_at = now() - interval '25 hours'; SET ROLE authenticated`);
    expect((await start()).allowed).toBe(true);
  });
  it('15,000 confirmed points add exactly one 210-diamond prize, and repeating the report adds nothing', async () => {
    const s = await start(); await finishedLongAgo();
    expect(await settle(a, s.id!, 15_000, 29_000)).toEqual({ score: 15_000, verified: true, prize: true, test: false });
    expect(await settle(a, s.id!, 15_000, 29_000)).toMatchObject({ prize: true, score: 15_000 });
    expect(await prizes()).toEqual([{ user_id: a, game: 'ex-swing', diamonds: 210, ff_uid: '12345678', status: 'pending' }]);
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
  it('test mode, a second win inside 24 hours and blocked accounts receive no prize', async () => {
    await db.exec(`UPDATE game_schedules SET reward_mode='test'`);
    const trial = await start(); await finishedLongAgo();
    expect(await settle(a, trial.id!, 15_000, 29_000)).toMatchObject({ prize: false, test: true });
    await db.exec(`UPDATE game_schedules SET reward_mode='real', mode='unlimited'`);
    const one = await start(); await finishedLongAgo(); expect((await settle(a, one.id!, 15_000, 29_000)).prize).toBe(true);
    const two = await start(); await finishedLongAgo(); expect((await settle(a, two.id!, 15_000, 29_000)).prize).toBe(false);
    await db.exec(`SELECT set_config('test.uid','${b}',false)`);
    const blocked = await start(); await finishedLongAgo();
    await db.exec(`UPDATE profiles SET banned=true WHERE id='${b}'`);
    expect((await settle(b, blocked.id!, 15_000, 29_000)).prize).toBe(false);
    expect((await start()).allowed).toBe(false);
    expect(await prizes()).toHaveLength(1);
  });
  it('an attempt the daily limit allowed to start is paid even when yesterday\'s prize is not yet 24 hours old', async () => {
    await db.exec(readFileSync('drizzle/migrations/0160_daily_prize_follows_the_allowed_start.sql', 'utf8'));
    const day1 = await start(); await finishedLongAgo(); expect((await settle(a, day1.id!, 15_000, 29_000)).prize).toBe(true);
    // Yesterday's attempt started 24 h 5 min ago, its prize was recorded 23 h 55 min ago.
    await db.exec(`UPDATE swing_sessions SET started_at = now() - interval '24 hours 5 minutes'; UPDATE game_prizes SET created_at = now() - interval '23 hours 55 minutes'`);
    const day2 = await start(); expect(day2.allowed).toBe(true); await finishedLongAgo();
    expect((await settle(a, day2.id!, 15_000, 29_000)).prize).toBe(true);
    expect((await start()).allowed).toBe(false);
    expect(await prizes()).toHaveLength(2);
  });
  it('players cannot settle a run themselves, use another player\'s run or read it', async () => {
    const s = await start(); await finishedLongAgo();
    await expect(settle(b, s.id!, 15_000, 29_000)).rejects.toThrow('Session unavailable');
    await db.exec('SET ROLE authenticated');
    await expect(settle(a, s.id!, 15_000, 29_000)).rejects.toThrow('permission denied');
    await expect(db.exec(`INSERT INTO swing_sessions(user_id,seed) VALUES('${a}',1)`)).rejects.toThrow('permission denied');
    await db.exec(`SELECT set_config('test.uid','${b}',false)`);
    expect((await db.query('SELECT * FROM swing_sessions')).rows).toEqual([]);
  });
  it('a closed game does not start', async () => {
    await db.exec(`UPDATE game_schedules SET open=false`);
    expect(await start()).toMatchObject({ allowed: false, closed: true });
  });
});
