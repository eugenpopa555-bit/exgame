import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PUZZLE_GOAL, PUZZLE_LEVELS, PUZZLE_POINTS, PUZZLE_PRIZE, PUZZLE_TOTAL_MS, createPuzzle, movePuzzle, puzzleNeighbours, puzzleNext, puzzlePlaced, puzzleSolved, puzzleTimeMs, replayPuzzle, validPuzzleEvents, type PuzzleEvent } from '@/game/puzzle/sim';

/** Walks every piece to its slot, first along its row and then up its column, one neighbour at a time, and turns it when it lies upside down. */
function solve(seed: number, pictures: number = PUZZLE_LEVELS.length) {
  const s = createPuzzle(seed), events: PuzzleEvent[] = [];
  const go = (a: number, b: number) => { events.push([a, b]); movePuzzle(s, a, b); if (events.length > 5000) throw new Error('solver is stuck'); };
  while (!s.won && s.level < pictures) {
    const level = s.level;
    for (let i = 0; i < s.piece.length && s.level === level; i++) {
      let j = s.piece.indexOf(i);
      while (s.level === level && j % s.cols !== i % s.cols) { const n = j % s.cols > i % s.cols ? j - 1 : j + 1; go(j, n); j = n; }
      while (s.level === level && j !== i) { go(j, j - s.cols); j -= s.cols; }
      if (s.level === level && s.flip[i]) go(i, i);
    }
  }
  return { s, events };
}

describe('EX PUZZLE rules', () => {
  it('pays 110 diamonds for all 10 pictures, 1,000 points each', () => {
    expect(PUZZLE_PRIZE).toBe(110); expect(PUZZLE_GOAL).toBe(10_000); expect(PUZZLE_LEVELS.length * PUZZLE_POINTS).toBe(PUZZLE_GOAL);
  });
  it('every picture has its own time, from 45 seconds to 5 minutes, 23.5 minutes together', () => {
    expect(puzzleTimeMs(0)).toBe(45_000); expect(puzzleTimeMs(9)).toBe(300_000); expect(PUZZLE_TOTAL_MS).toBe(1_410_000);
    for (let i = 1; i < PUZZLE_LEVELS.length; i++) expect(puzzleTimeMs(i)).toBeGreaterThan(puzzleTimeMs(i - 1));
  });
  it('pictures grow from 9 to 30 pieces and no piece starts in its place', () => {
    expect(PUZZLE_LEVELS[0].cols * PUZZLE_LEVELS[0].rows).toBe(9); expect(PUZZLE_LEVELS[9].cols * PUZZLE_LEVELS[9].rows).toBe(30);
    for (let seed = 1; seed < 60; seed++) for (let pics = 0; pics < 10; pics += 3) {
      const { s } = solve(seed, pics);
      expect(s.level).toBe(pics); expect(puzzlePlaced(s)).toBe(0);
      expect([...s.piece].sort((x, y) => x - y)).toEqual(s.piece.map((_, i) => i));
    }
  });
  it('a player who moves nothing wins nothing', () => {
    const run = replayPuzzle(5, []);
    expect(run.score).toBe(0); expect(run.won).toBe(false);
  });
  it('solving all ten pictures gives exactly 10,000 and the replay from the same seed and moves agrees', () => {
    const { s, events } = solve(77);
    expect(s.won).toBe(true); expect(s.score).toBe(10_000);
    const again = replayPuzzle(77, events);
    expect(again.score).toBe(10_000); expect(again.won).toBe(true); expect(again.moves).toBe(s.moves);
    expect(replayPuzzle(78, events).won).toBe(false);
  });
  it('nine pictures give 9,000 and no win', () => {
    const { s, events } = solve(9, 9);
    expect(s.score).toBe(9000); expect(replayPuzzle(9, events).won).toBe(false);
  });
  it('a piece moves only into the slot next to it, never across the board or around a row end', () => {
    const s = createPuzzle(3), before = [...s.piece];
    for (const [a, b] of [[0, 2], [0, 4], [0, 8], [2, 3], [5, 6], [1, 7]] as const) {
      expect(puzzleNeighbours(s, a, b)).toBe(false);
      movePuzzle(s, a, b); expect(s.piece).toEqual(before); expect(s.hit).toBe(0); expect(s.moves).toBe(0);
    }
    movePuzzle(s, 0, 1); expect(s.piece[0]).toBe(before[1]); expect(s.piece[1]).toBe(before[0]); expect(s.moves).toBe(1);
    movePuzzle(s, 4, 7); expect(s.piece[4]).toBe(before[7]); expect(s.moves).toBe(2);
    expect(puzzleNext(s, 0, 0)).toBe(-1); expect(puzzleNext(s, 0, 3)).toBe(-1); expect(puzzleNext(s, 2, 1)).toBe(-1); expect(puzzleNext(s, 8, 2)).toBe(-1);
    expect(puzzleNext(s, 4, 0)).toBe(1); expect(puzzleNext(s, 4, 1)).toBe(5); expect(puzzleNext(s, 4, 2)).toBe(7); expect(puzzleNext(s, 4, 3)).toBe(3);
  });
  it('a piece lying upside down in its place does not count until it is turned', () => {
    const { s: t } = solve(3, 1);
    expect(t.canFlip).toBe(true);
    const home = t.flip.indexOf(true); expect(home).toBeGreaterThanOrEqual(0);
    const upright = t.piece[home] === home;
    expect(puzzleSolved(t, home)).toBe(false);
    movePuzzle(t, home, home); expect(t.flip[home]).toBe(false); expect(puzzleSolved(t, home)).toBe(upright);
  });
  it('the first picture has no upside-down pieces and turning does nothing there', () => {
    const s = createPuzzle(11);
    expect(s.flip.some(Boolean)).toBe(false);
    movePuzzle(s, 2, 2); expect(s.moves).toBe(0); expect(s.flip[2]).toBe(false);
  });
  it('rejects moves that are fractional, outside the board or malformed', () => {
    expect(validPuzzleEvents([[0, 5], [29, 29]])).toBe(true);
    expect(validPuzzleEvents([[0, 47]])).toBe(true); expect(validPuzzleEvents([[0, 48]])).toBe(false);
    expect(validPuzzleEvents([[1.5, 2]])).toBe(false);
    expect(validPuzzleEvents([[-1, 2]])).toBe(false);
    expect(validPuzzleEvents([[1, 2, 3]])).toBe(false);
    expect(validPuzzleEvents('x')).toBe(false);
  });
});

describe('EX PUZZLE attempts and prize', () => {
  const db = new PGlite();
  const a = '11111111-1111-4111-8111-111111111111', b = '22222222-2222-4222-8222-222222222222';
  const sql = readFileSync('drizzle/migrations/0147_ex_puzzle_game.sql', 'utf8');
  const start = async () => (await db.query<{ r: { allowed: boolean; id?: string; nextAt?: string | null; closed?: boolean; realPrizes?: boolean } }>('SELECT start_puzzle() r')).rows[0]!.r;
  const settle = async (who: string, id: string, score: number, moves: number) => (await db.query<{ r: { score: number; verified: boolean; prize: boolean; test: boolean } }>(`SELECT settle_puzzle('${who}','${id}',${score},${moves}) r`)).rows[0]!.r;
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
    await db.exec(sql.slice(sql.indexOf('-- puzzle:begin'), sql.indexOf('-- puzzle:end')));
    const clocks = readFileSync('drizzle/migrations/0148_ex_puzzle_picture_clocks.sql', 'utf8');
    await db.exec(clocks.slice(clocks.indexOf('-- puzzle2:begin'), clocks.indexOf('-- puzzle2:end')));
  }, 60_000);
  afterAll(() => db.close());
  beforeEach(async () => {
    await db.exec(`RESET ROLE; TRUNCATE puzzle_sessions, game_prizes, game_schedules; INSERT INTO game_schedules(game) VALUES('ex-puzzle'); UPDATE profiles SET banned=false; SELECT set_config('test.uid','${a}',false);`);
  });
  const finishedLongAgo = () => db.exec(`UPDATE puzzle_sessions SET started_at = now() - interval '10 minutes' WHERE finished_at IS NULL`);

  it('allows one attempt per day and tells when the next one opens', async () => {
    await db.exec('SET ROLE authenticated');
    const first = await start();
    expect(first.allowed).toBe(true); expect(first.realPrizes).toBe(true);
    const second = await start();
    expect(second.allowed).toBe(false); expect(second.nextAt).toBeTruthy();
    await db.exec(`RESET ROLE; UPDATE puzzle_sessions SET started_at = now() - interval '25 hours'; SET ROLE authenticated`);
    expect((await start()).allowed).toBe(true);
  });
  it('10,000 confirmed points add exactly one 110-diamond prize, and repeating the report adds nothing', async () => {
    const s = await start(); await finishedLongAgo();
    expect(await settle(a, s.id!, 10_000, 300)).toEqual({ score: 10_000, verified: true, prize: true, test: false });
    expect(await settle(a, s.id!, 10_000, 300)).toMatchObject({ prize: true, score: 10_000 });
    expect(await prizes()).toEqual([{ user_id: a, game: 'ex-puzzle', diamonds: 110, ff_uid: '12345678', status: 'pending' }]);
  });
  it('9,000 points win nothing', async () => {
    const s = await start(); await finishedLongAgo();
    expect(await settle(a, s.id!, 9_000, 300)).toMatchObject({ score: 9_000, verified: true, prize: false });
    expect(await prizes()).toEqual([]);
  });
  it('a run reported faster than real time is not counted', async () => {
    const s = await start();
    expect(await settle(a, s.id!, 10_000, 300)).toEqual({ score: 0, verified: false, prize: false, test: false });
    expect(await prizes()).toEqual([]);
  });
  it('a run reported after all the picture clocks together have passed is not counted', async () => {
    const s = await start();
    await db.exec(`UPDATE puzzle_sessions SET started_at = now() - interval '25 minutes'`);
    expect(await settle(a, s.id!, 10_000, 300)).toEqual({ score: 0, verified: false, prize: false, test: false });
    expect(await prizes()).toEqual([]);
  });
  it('test mode and blocked accounts receive no prize; a daily game pays once per 24 hours, an unlimited one every win', async () => {
    await db.exec(`UPDATE game_schedules SET reward_mode='test'`);
    const trial = await start(); await finishedLongAgo();
    expect(await settle(a, trial.id!, 10_000, 300)).toMatchObject({ prize: false, test: true });
    await db.exec(`UPDATE game_schedules SET reward_mode='real', mode='unlimited'`);
    const one = await start(); await finishedLongAgo(); expect((await settle(a, one.id!, 10_000, 300)).prize).toBe(true);
    const two = await start(); await finishedLongAgo(); expect((await settle(a, two.id!, 10_000, 300)).prize).toBe(true);
    const three = await start(); await finishedLongAgo();
    await db.exec(`UPDATE game_schedules SET mode='daily'`);
    expect((await settle(a, three.id!, 10_000, 300)).prize).toBe(false);
    await db.exec(`UPDATE game_schedules SET mode='unlimited'; SELECT set_config('test.uid','${b}',false)`);
    const blocked = await start(); await finishedLongAgo();
    await db.exec(`UPDATE profiles SET banned=true WHERE id='${b}'`);
    expect((await settle(b, blocked.id!, 10_000, 300)).prize).toBe(false);
    expect((await start()).allowed).toBe(false);
    expect(await prizes()).toHaveLength(2);
  });
  it('players cannot settle a run themselves, use another player\'s run or read it', async () => {
    const s = await start(); await finishedLongAgo();
    await expect(settle(b, s.id!, 10_000, 300)).rejects.toThrow('Session unavailable');
    await db.exec('SET ROLE authenticated');
    await expect(settle(a, s.id!, 10_000, 300)).rejects.toThrow('permission denied');
    await expect(db.exec(`INSERT INTO puzzle_sessions(user_id,seed) VALUES('${a}',1)`)).rejects.toThrow('permission denied');
    await db.exec(`SELECT set_config('test.uid','${b}',false)`);
    expect((await db.query('SELECT * FROM puzzle_sessions')).rows).toEqual([]);
  });
  it('a closed game does not start', async () => {
    await db.exec(`UPDATE game_schedules SET open=false`);
    expect(await start()).toMatchObject({ allowed: false, closed: true });
  });
});
