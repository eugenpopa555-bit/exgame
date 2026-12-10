import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { initialDraughts } from '@/lib/draughts-rules';
import { robotPlayerMove, type RobotMatch } from '@/lib/draughts-robot-match';

const db = new PGlite();
const player = '11111111-1111-4111-8111-111111111111', other = '22222222-2222-4222-8222-222222222222';
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('app.user',true),'')::uuid$$;
    CREATE TABLE profiles(id uuid PRIMARY KEY,banned boolean DEFAULT false,ff_status text DEFAULT 'verified',ff_uid text,ff_nickname text);
    GRANT SELECT ON profiles TO authenticated;
    CREATE TABLE game_schedules(game text PRIMARY KEY,enabled boolean DEFAULT true,visible boolean DEFAULT true,mode text DEFAULT 'unlimited',reward_mode text DEFAULT 'test',CONSTRAINT draughts_free_mode CHECK(game<>'russian-draughts' OR reward_mode='test'));
    CREATE FUNCTION game_is_open(text) RETURNS boolean LANGUAGE sql AS $$SELECT coalesce((SELECT enabled AND visible FROM public.game_schedules WHERE game=$1),false)$$;
    CREATE TABLE game_prizes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,game text CONSTRAINT game_prizes_game_check CHECK(game IN('lucky-wheel','diamond-racing','piano-tiles')),source_key text UNIQUE,diamonds integer,prize_label text,ff_uid text,nickname text,status text DEFAULT 'pending',wallet_banked boolean DEFAULT false,created_at timestamptz DEFAULT now());
    CREATE TABLE prize_wallets(user_id uuid PRIMARY KEY,balance integer);
    CREATE TABLE prize_wallet_ledger(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,amount integer);
  `);
  await db.exec(readFileSync('drizzle/migrations/0109_verified_free_robot_vouchers.sql','utf8'));
  await db.exec(readFileSync('drizzle/migrations/0110_allow_free_robot_reward_mode.sql','utf8'));
  await db.exec(readFileSync('drizzle/migrations/0128_robot_levels_weekly_voucher.sql','utf8'));
  await db.exec(readFileSync('drizzle/migrations/0141_robot_monthly_voucher_on_hard.sql','utf8'));
});
beforeEach(async () => {
  await db.exec(`DELETE FROM draughts_robot_matches;DELETE FROM game_prizes;DELETE FROM prize_wallets;DELETE FROM prize_wallet_ledger;DELETE FROM profiles;DELETE FROM game_schedules;
    INSERT INTO profiles(id,ff_uid) VALUES('${player}','10001'),('${other}','10002');
    INSERT INTO game_schedules(game,reward_mode) VALUES('russian-draughts','real');INSERT INTO prize_wallets VALUES('${player}',110);`);
  await as(player);
});
afterAll(() => db.close());
async function as(user: string) { await db.query("SELECT set_config('app.user',$1,false)",[user]); }
async function start(user = player) {
  const row = (await db.query<{match: RobotMatch}>('SELECT start_verified_robot($1,$2) AS match',[user,JSON.stringify(initialDraughts())])).rows[0];
  if (!row) throw new Error('No match'); return row.match;
}
async function settle(match: RobotMatch, winner: 'white'|'black'|'draw', user = player) {
  const row = (await db.query<{match: RobotMatch}>('SELECT commit_verified_robot($1,$2,$3,$4,$5,$6) AS match',[user,match.id,match.version,JSON.stringify({...match.state,winner}),match.white_ms,match.black_ms])).rows[0];
  if (!row) throw new Error('No match'); return row.match;
}
async function prizes() { return (await db.query('SELECT user_id,game,diamonds,prize_label,status FROM game_prizes')).rows; }
async function balances() { return (await db.query('SELECT balance FROM prize_wallets WHERE user_id=$1',[player])).rows; }

it('the saved robot prize mode can switch between real and test despite the old demo-only restriction', async () => {
  await db.exec("UPDATE game_schedules SET reward_mode='test' WHERE game='russian-draughts'");
  expect((await db.query("SELECT reward_mode FROM game_schedules WHERE game='russian-draughts'")).rows).toEqual([{reward_mode:'test'}]);
  await db.exec("UPDATE game_schedules SET reward_mode='real' WHERE game='russian-draughts'");
  expect((await db.query("SELECT reward_mode FROM game_schedules WHERE game='russian-draughts'")).rows).toEqual([{reward_mode:'real'}]);
});

it('a server-confirmed human win on hard saves exactly one monthly voucher for the caller', async () => {
  const old = await start();
  const state = {...old.state,pieces:[{x:2,y:5,side:'white' as const,king:false},{x:1,y:6,side:'black' as const,king:false}],repetitions:[]};
  const next = robotPlayerMove({...old,state},42,56,Date.parse(old.turn_at));
  expect(next.state.winner).toBe('white');
  const result = await settle({...old,state},'white');
  expect(result.prize_id).toBeTypeOf('string');
  expect(await prizes()).toEqual([{user_id:player,game:'russian-draughts',diamonds:2600,prize_label:'Voucher lunar',status:'pending'}]);
  expect(await balances()).toEqual([{balance:110}]);
});
it('a loss never creates a prize, debit or wallet history', async () => {
  const result = await settle(await start(),'black');
  expect(result.prize_id).toBeNull(); expect(await prizes()).toEqual([]);
  expect(await balances()).toEqual([{balance:110}]);
  expect((await db.query('SELECT * FROM prize_wallet_ledger')).rows).toEqual([]);
});
it('a draw grants no voucher', async () => { await settle(await start(),'draw'); expect(await prizes()).toEqual([]); });
it('closing an active game is idempotent and has no financial effect', async () => {
  const old = await start();
  await db.query('SELECT close_verified_robot($1,$2)',[player,old.id]);
  await db.query('SELECT close_verified_robot($1,$2)',[player,old.id]);
  expect((await db.query('SELECT status FROM draughts_robot_matches WHERE id=$1',[old.id])).rows).toEqual([{status:'closed'}]);
  expect(await prizes()).toEqual([]); expect(await balances()).toEqual([{balance:110}]);
});
it('repeated finish and stale concurrent moves cannot award a second voucher', async () => {
  const old = await start(), won = await settle(old,'white');
  expect((await settle(old,'white')).prize_id).toBe(won.prize_id);
  expect((await settle(old,'black')).state.winner).toBe('white');
  expect(await prizes()).toHaveLength(1);
});
it('a closed game cannot later be converted into a win', async () => {
  const old = await start(); await db.query('SELECT close_verified_robot($1,$2)',[player,old.id]);
  expect((await settle(old,'white')).status).toBe('closed'); expect(await prizes()).toEqual([]);
});
it('test attempts stay ineligible after the admin enables prizes', async () => {
  await db.exec("UPDATE game_schedules SET reward_mode='test'"); const old = await start();
  expect(old.reward_eligible).toBe(false); await db.exec("UPDATE game_schedules SET reward_mode='real'");
  await settle(old,'white'); expect(await prizes()).toEqual([]);
});
it('switching to test before a victory prevents a new voucher', async () => {
  const old = await start(); await db.exec("UPDATE game_schedules SET reward_mode='test'");
  await settle(old,'white'); expect(await prizes()).toEqual([]);
});
it('unverified players may practice but cannot earn a deliverable voucher', async () => {
  await db.query("UPDATE profiles SET ff_status='unavailable' WHERE id=$1",[player]);
  const old = await start(); expect(old.reward_eligible).toBe(false); await settle(old,'white'); expect(await prizes()).toEqual([]);
});
it('banned players cannot start or settle a match', async () => {
  const old = await start(); await db.query('UPDATE profiles SET banned=true WHERE id=$1',[player]);
  await expect(start()).rejects.toThrow('Forbidden'); await expect(settle(old,'white')).rejects.toThrow('Forbidden');
});
it('hidden games reject starts and new moves, but allow explicit exit', async () => {
  const old = await start(); await db.exec('UPDATE game_schedules SET visible=false');
  await expect(start()).rejects.toThrow('Game closed'); await expect(settle(old,'white')).rejects.toThrow('Game closed');
  await db.query('SELECT close_verified_robot($1,$2)',[player,old.id]); expect(await prizes()).toEqual([]);
});
it('starting and reloading reuse the same active match without resetting its clocks', async () => {
  const old = await start(); await db.query('UPDATE draughts_robot_matches SET white_ms=590000,version=2 WHERE id=$1',[old.id]);
  const resumed = await start(); expect(resumed.id).toBe(old.id); expect(resumed.white_ms).toBe(590000); expect(resumed.version).toBe(2);
});
it('the administrator daily limit remains enforced for new attempts', async () => {
  await db.exec("UPDATE game_schedules SET mode='daily'"); const old = await start();
  await db.query('SELECT close_verified_robot($1,$2)',[player,old.id]); await expect(start()).rejects.toThrow('Daily limit');
});
it('an opponent cannot read or settle another players match', async () => {
  const old = await start(); await expect(settle(old,'white',other)).rejects.toThrow('Forbidden');
  await as(other); await db.exec('SET ROLE authenticated');
  try { expect((await db.query('SELECT id FROM draughts_robot_matches')).rows).toEqual([]); } finally { await db.exec('RESET ROLE'); }
});
it('the browser has no direct writes or settlement/start privileges', async () => {
  const old = await start(); await db.exec('SET ROLE authenticated');
  try {
    await expect(start()).rejects.toThrow('permission denied');
    await expect(settle(old,'white')).rejects.toThrow('permission denied');
    await expect(db.query("UPDATE draughts_robot_matches SET state='{}' WHERE id=$1",[old.id])).rejects.toThrow('permission denied');
    expect((await db.query('SELECT id FROM draughts_robot_matches')).rows).toEqual([{id:old.id}]);
  } finally { await db.exec('RESET ROLE'); }
});
it('settled vouchers and match records remain unchanged on close or replayed commits', async () => {
  const old = await start(), won = await settle(old,'white');
  await db.query("UPDATE game_prizes SET status='delivered' WHERE id=$1",[won.prize_id]);
  const before = (await db.query('SELECT * FROM game_prizes')).rows;
  await db.query('SELECT close_verified_robot($1,$2)',[player,old.id]); await settle(old,'black');
  expect((await db.query('SELECT * FROM game_prizes')).rows).toEqual(before);
  expect((await db.query<{state:RobotMatch['state']}>('SELECT state FROM draughts_robot_matches WHERE id=$1',[old.id])).rows[0]?.state).toEqual(won.state);
});
it('a verified win on the easy level also earns the weekly voucher', async () => {
  const row = (await db.query<{match: RobotMatch}>('SELECT start_verified_robot($1,$2,$3) AS match',[player,JSON.stringify(initialDraughts()),'easy'])).rows[0];
  if (!row) throw new Error('No match');
  expect(row.match.level).toBe('easy');
  const result = await settle(row.match,'white');
  expect(result.prize_id).toBeTypeOf('string');
  expect(await prizes()).toEqual([{user_id:player,game:'russian-draughts',diamonds:450,prize_label:'Voucher săptămânal',status:'pending'}]);
});
const easy = async () => { const row = (await db.query<{match: RobotMatch}>('SELECT start_verified_robot($1,$2,$3) AS match',[player,JSON.stringify(initialDraughts()),'easy'])).rows[0]; if (!row) throw new Error('No match'); return row.match; };
const labels = async () => (await db.query<{prize_label:string}>('SELECT prize_label FROM game_prizes ORDER BY created_at,prize_label')).rows.map(r => r.prize_label);
it('a second easy win within 7 days is played without a prize, a win after 7 days earns the weekly voucher again', async () => {
  await settle(await easy(),'white');
  const again = await settle(await easy(),'white');
  expect(again.prize_id).toBeNull();
  expect(await prizes()).toHaveLength(1);
  await db.exec("UPDATE game_prizes SET created_at=now()-interval '8 days'");
  const later = await settle(await easy(),'white');
  expect(later.prize_id).toBeTypeOf('string');
  expect(await labels()).toEqual(['Voucher săptămânal','Voucher săptămânal']);
});
it('after the weekly voucher is won, a hard win earns the monthly voucher', async () => {
  await settle(await easy(),'white');
  const hard = await settle(await start(),'white');
  expect(hard.prize_id).toBeTypeOf('string');
  expect((await labels()).sort()).toEqual(['Voucher lunar','Voucher săptămânal']);
});
it('the monthly voucher is won once per 30 days; with both won, wins earn nothing', async () => {
  await settle(await start(),'white');
  expect(await labels()).toEqual(['Voucher lunar']);
  // Monthly on cooldown: a hard win falls back to the weekly voucher, then to nothing.
  await settle(await start(),'white');
  expect((await labels()).sort()).toEqual(['Voucher lunar','Voucher săptămânal']);
  expect((await settle(await start(),'white')).prize_id).toBeNull();
  expect((await settle(await easy(),'white')).prize_id).toBeNull();
  expect(await prizes()).toHaveLength(2);
  await db.exec("UPDATE game_prizes SET created_at=now()-interval '29 days' WHERE prize_label='Voucher lunar'");
  await db.exec("UPDATE game_prizes SET created_at=now()-interval '3 days' WHERE prize_label='Voucher săptămânal'");
  expect((await settle(await start(),'white')).prize_id).toBeNull();
  await db.exec("UPDATE game_prizes SET created_at=now()-interval '31 days' WHERE prize_label='Voucher lunar'");
  expect((await settle(await start(),'white')).prize_id).toBeTypeOf('string');
  expect((await labels()).filter(l => l === 'Voucher lunar')).toHaveLength(2);
});
it('an easy win never earns the monthly voucher', async () => {
  await settle(await easy(),'white'); await settle(await easy(),'white');
  expect(await labels()).toEqual(['Voucher săptămânal']);
});
it('an unknown level cannot start a match', async () => {
  await expect(db.query('SELECT start_verified_robot($1,$2,$3)',[player,JSON.stringify(initialDraughts()),'godmode'])).rejects.toThrow('Invalid level');
});
