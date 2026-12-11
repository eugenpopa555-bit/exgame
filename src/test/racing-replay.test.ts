import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RACE_MAX_FRAMES, packRaceFrame, readRaceFrame, replayRace, validRaceFrames } from '@/game/diamond-racing/replay';
import { MIN_PRIZE_DIAMONDS, clamp, createRaceState, finishPrize, seedCourse, seededRandom, startRace, stepRace, type RaceInput, type RaceState } from '@/game/diamond-racing/rules';

/** Plays a race the way the browser does: uneven frame times, analogue inputs, every step taken from the packed frame. */
function play(seed: number, drive: (state: RaceState) => RaceInput, jitter = seededRandom(seed + 7)) {
  const state = createRaceState('diamond');
  seedCourse(state, seed);
  startRace(state);
  const frames: number[] = [];
  while (state.phase === 'running' && frames.length < RACE_MAX_FRAMES) {
    const frame = packRaceFrame(0.004 + jitter() * 0.03, drive(state));
    const step = readRaceFrame(frame);
    frames.push(frame);
    stepRace(state, step.input, step.dt);
  }
  return { state, frames };
}

/** Steers for the next diamond still on the road, around grenades, barriers and rivals, easing off when the diamond is far to the side. */
const collector = (state: RaceState): RaceInput => {
  const next = state.diamonds.find(diamond => !diamond.collected && !diamond.missed && diamond.progress > state.progress - 1);
  let target = next ? next.lateral : 0;
  const hazards = [...state.grenades.filter(grenade => !grenade.taken), ...state.obstacles.filter(obstacle => !obstacle.surprise || (obstacle.revealed && !obstacle.hit)), ...state.bots];
  for (const hazard of hazards) {
    const ahead = hazard.progress - state.progress;
    if (ahead > -4 && ahead < 14 && Math.abs(hazard.lateral - target) < 2.6) target = hazard.lateral + (hazard.lateral > 0 ? -2.9 : 2.9);
  }
  const error = state.lateral - target;
  const late = Math.abs(error) > 1.6 && (next ? next.progress - state.progress : 99) < 12;
  return { throttle: late ? 0.7 : 1, brake: 0, steer: clamp(error * 2.5, -1, 1) };
};

describe('EX DIAMOND RACING verified replay', () => {
  it('the server replay counts exactly the diamonds of the race the player drove', () => {
    for (const seed of [1, 77, 2_000_000_011]) {
      const { state, frames } = play(seed, collector);
      const replay = replayRace(seed, frames);
      expect(validRaceFrames(frames)).toBe(true);
      expect({ phase: replay.phase, collected: replay.collected, prize: replay.prize }).toEqual({ phase: state.phase, collected: state.collected, prize: finishPrize(state) });
    }
  });
  it('a finished race with at least 100 diamonds is worth the diamonds collected, never more than 160', () => {
    const { state, frames } = play(77, collector);
    expect(state.phase).toBe('won');
    expect(state.collected).toBeGreaterThanOrEqual(MIN_PRIZE_DIAMONDS);
    const replay = replayRace(77, frames);
    expect(replay.prize).toBe(state.collected);
    expect(replay.prize).toBeLessThanOrEqual(160);
    expect(replay.ms).toBeLessThanOrEqual(64_100);
  });
  it('a race cut before the finish, or one that only drives straight, is worth nothing', () => {
    const { frames } = play(77, collector);
    expect(replayRace(77, frames.slice(0, frames.length - 40)).prize).toBe(0);
    const straight = play(5, () => ({ throttle: 1, brake: 0, steer: 0 }));
    expect(replayRace(5, straight.frames).prize).toBe(0);
  });
  it('rejects frames the game could not have produced', () => {
    const good = packRaceFrame(1 / 60, { throttle: 1, brake: 0, steer: 0.5 });
    expect(readRaceFrame(good)).toMatchObject({ time: 167, valid: true, input: { throttle: 1, brake: 0, steer: 0.5 } });
    expect(validRaceFrames([good])).toBe(true);
    expect(validRaceFrames([0.5])).toBe(false);
    expect(validRaceFrames([100])).toBe(false); // no time passes
    expect(validRaceFrames([600 * 4194304 + 100])).toBe(false); // a step longer than the rules allow
    expect(validRaceFrames([167 * 4194304 + 127 * 32768 + 100])).toBe(false); // more than full throttle
    expect(validRaceFrames(Array.from({ length: RACE_MAX_FRAMES + 1 }, () => good))).toBe(false);
  });
});

const me = '11111111-1111-4111-8111-111111111111';
async function database() {
  const db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    CREATE TABLE profiles(id uuid PRIMARY KEY, ff_uid text, ff_nickname text, banned boolean DEFAULT false);
    INSERT INTO profiles VALUES('${me}','123456789','Test',false);
    CREATE TABLE game_schedules(game text PRIMARY KEY, reward_mode text, mode text); INSERT INTO game_schedules VALUES('diamond-racing','real','daily');
    CREATE TABLE racing_attempts(user_id uuid PRIMARY KEY, last_started_at timestamptz, real_prizes boolean);
    CREATE TABLE game_prizes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, game text, source_key text UNIQUE, diamonds integer, ff_uid text, nickname text, created_at timestamptz DEFAULT now());
    CREATE FUNCTION game_is_open(text) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
    CREATE FUNCTION game_is_unlimited(_game text) RETURNS boolean LANGUAGE sql AS $$ SELECT mode='unlimited' FROM public.game_schedules WHERE game=_game $$;
    CREATE FUNCTION game_has_real_prizes(_game text) RETURNS boolean LANGUAGE sql AS $$ SELECT reward_mode='real' FROM public.game_schedules WHERE game=_game $$;`);
  await db.exec(readFileSync('drizzle/migrations/0154_verified_diamond_racing.sql', 'utf8'));
  await db.exec(`SELECT set_config('request.jwt.claim.sub','${me}',false)`);
  return db;
}
type Start = { allowed: boolean; id: string; seed: number; realPrizes: boolean };
type Settled = { collected: number; verified: boolean; prize: boolean; test: boolean };
const start = async (db: PGlite) => (await db.query<{ r: Start }>('SELECT start_racing_attempt() r')).rows[0]!.r;
const settle = async (db: PGlite, id: string, collected: number, ms: number) => (await db.query<{ r: Settled }>('SELECT settle_racing($1,$2,$3,$4) r', [me, id, collected, ms])).rows[0]!.r;
const age = (db: PGlite, id: string, seconds: number) => db.query(`UPDATE racing_sessions SET started_at = now() - make_interval(secs => $2) WHERE id = $1`, [id, seconds]);

describe('EX DIAMOND RACING settlement', () => {
  it('a verified finish pays the diamonds counted by the server once, and a repeat of the same race pays nothing more', async () => {
    const db = await database();
    try {
      const race = await start(db);
      expect(race).toMatchObject({ allowed: true, realPrizes: true });
      await age(db, race.id, 70);
      expect(await settle(db, race.id, 123, 45_000)).toEqual({ collected: 123, verified: true, prize: true, test: false });
      expect(await settle(db, race.id, 160, 45_000)).toMatchObject({ collected: 123, prize: true });
      expect((await db.query('SELECT game, diamonds, ff_uid FROM game_prizes')).rows).toEqual([{ game: 'diamond-racing', diamonds: 123, ff_uid: '123456789' }]);
    } finally { await db.close(); }
  });
  it('pays nothing below 100 diamonds, for a race longer than the time that really passed, or for a rejected recording', async () => {
    const db = await database();
    try {
      await db.exec(`UPDATE game_schedules SET mode='unlimited'`);
      const low = await start(db); await age(db, low.id, 70);
      expect(await settle(db, low.id, 0, 45_000)).toMatchObject({ verified: true, prize: false });
      const fast = await start(db); await age(db, fast.id, 10);
      expect(await settle(db, fast.id, 150, 45_000)).toEqual({ collected: 0, verified: false, prize: false, test: false });
      const bad = await start(db); await age(db, bad.id, 70);
      expect(await settle(db, bad.id, -1, 0)).toMatchObject({ verified: false, prize: false });
      expect((await db.query('SELECT 1 FROM game_prizes')).rows).toHaveLength(0);
    } finally { await db.close(); }
  });
  it('one prize per 24 hours on the daily schedule, every verified win when the owner sets unlimited', async () => {
    const db = await database();
    try {
      const first = await start(db); await age(db, first.id, 70);
      expect((await settle(db, first.id, 110, 45_000)).prize).toBe(true);
      expect((await start(db)).allowed).toBe(false);
      await db.exec(`UPDATE game_schedules SET mode='unlimited'`);
      const second = await start(db); await age(db, second.id, 70);
      expect((await settle(db, second.id, 105, 45_000)).prize).toBe(true);
      await db.exec(`UPDATE game_schedules SET mode='daily'; UPDATE racing_attempts SET last_started_at = now() - interval '25 hours'`);
      const third = await start(db); await age(db, third.id, 70);
      expect(await settle(db, third.id, 105, 45_000)).toMatchObject({ verified: true, prize: false });
    } finally { await db.close(); }
  });
  it('a race started as practice stays practice, and players cannot call the settlement themselves', async () => {
    const db = await database();
    try {
      await db.exec(`UPDATE game_schedules SET reward_mode='test'`);
      const race = await start(db);
      expect(race.realPrizes).toBe(false);
      await db.exec(`UPDATE game_schedules SET reward_mode='real'`);
      await age(db, race.id, 70);
      expect(await settle(db, race.id, 150, 45_000)).toMatchObject({ prize: false, test: true });
      await db.exec('SET ROLE authenticated');
      await expect(settle(db, race.id, 150, 45_000)).rejects.toThrow(/permission denied/);
    } finally { await db.close(); }
  });
});
