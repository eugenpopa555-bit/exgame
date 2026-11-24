import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

const db = new PGlite();
const player = '11111111-1111-4111-8111-111111111111';
const peer = '22222222-2222-4222-8222-222222222222';
const admin = '33333333-3333-4333-8333-333333333333';
const blocked = '44444444-4444-4444-8444-444444444444';
const prize = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
type Summary = { balance: number; totalWon: number; unbanked: number; reserved: number; delivered: number; managedPending: number; prizes: { id: string }[]; vouchers: { id: string }[] };

beforeAll(async () => {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('app.user',true),'')::uuid$$;
    CREATE FUNCTION public.has_role(u uuid,r text) RETURNS boolean LANGUAGE sql AS $$SELECT u='${admin}'::uuid AND r='superadmin'$$;
    CREATE TABLE public.profiles(id uuid PRIMARY KEY,banned boolean DEFAULT false,ff_status text DEFAULT 'verified',ff_uid text,ff_region text DEFAULT 'RU',ff_nickname text,ff_level integer,avatar_url text);
    CREATE TABLE public.game_prizes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,game text,diamonds integer,prize_label text,status text DEFAULT 'pending',source_key text,delivered_at timestamptz,delivered_by uuid,created_at timestamptz DEFAULT now());
    CREATE TABLE public.game_reward_orders(user_id uuid,source_id text,diamonds integer,status text DEFAULT 'pending');
    CREATE TABLE public.telegram_links(user_id uuid PRIMARY KEY,chat_id bigint UNIQUE);
    CREATE TABLE public.telegram_deliveries(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,chat_id bigint,event_key text,body_ro text,body_ru text,destination_path text,status text DEFAULT 'pending',UNIQUE(user_id,event_key));
    GRANT ALL ON public.telegram_deliveries TO service_role;
    ALTER TABLE public.telegram_deliveries ENABLE ROW LEVEL SECURITY;
  `);
  await db.exec(readFileSync('drizzle/migrations/0076_activity_calendar_manual_rewards.sql', 'utf8'));
  await db.exec(readFileSync('drizzle/migrations/0098_free_prize_wallet.sql', 'utf8'));
  await db.exec(readFileSync('drizzle/migrations/0104_wallet_totals_and_confirmed_withdrawal_announcements.sql', 'utf8'));
  await db.exec(readFileSync('drizzle/migrations/0105_wallet_player_winnings.sql', 'utf8'));
  await db.exec(readFileSync('drizzle/migrations/0106_activity_prize_wallet_choices.sql', 'utf8'));
});
beforeEach(async () => {
  await db.exec(`DELETE FROM telegram_deliveries; DELETE FROM telegram_links; DELETE FROM prize_wallet_ledger; DELETE FROM prize_withdrawals; DELETE FROM prize_wallets; DELETE FROM game_reward_orders; DELETE FROM game_prizes; DELETE FROM activity_audit; DELETE FROM activity_claims; DELETE FROM activity_days; DELETE FROM activity_presence; DELETE FROM profiles;
    INSERT INTO profiles(id,ff_uid,ff_nickname,banned) VALUES('${player}','10001','Câștigător',false),('${peer}','10002','Игрок',false),('${admin}','10003','Admin',false),('${blocked}','10004','Blocked',true);
    INSERT INTO telegram_links VALUES('${player}',101),('${peer}',102),('${blocked}',104);
    INSERT INTO game_prizes(id,user_id,game,diamonds,source_key) VALUES('${prize}','${player}','lucky-wheel',1500,'source');`);
  await as(player);
});
afterAll(() => db.close());
async function as(id: string) { await db.query("SELECT set_config('app.user',$1,false)", [id]); }
async function summary() {
  const row = (await db.query<{ summary: Summary }>('SELECT wallet_summary() AS summary')).rows[0];
  if (!row) throw new Error('Missing wallet summary');
  return row.summary;
}
async function bank() { await db.query('SELECT wallet_bank($1)', [prize]); }
async function withdraw() {
  const row = (await db.query<{ id: string }>('SELECT wallet_withdraw(500,$1,$2) AS id', ['10001', crypto.randomUUID()])).rows[0];
  if (!row) throw new Error('Missing withdrawal');
  return row.id;
}
async function decide(id: string, action: string, reference = 'receipt') {
  return (await db.query<{ ok: boolean }>('SELECT wallet_decide($1,$2,$3) AS ok', [id, action, reference])).rows[0]?.ok;
}
async function deliveries() { return (await db.query<{ user_id: string; body_ro: string; body_ru: string; status: string }>('SELECT user_id,body_ro,body_ru,status FROM telegram_deliveries ORDER BY user_id')).rows; }
async function complete() { await bank(); const id = await withdraw(); await as(admin); await decide(id, 'claim'); await decide(id, 'complete'); return id; }

it('shows existing unsaved real winnings immediately without creating a credit', async () => {
  expect(await summary()).toMatchObject({ totalWon: 1500, balance: 0, unbanked: 1500, reserved: 0, delivered: 0 });
  expect((await db.query('SELECT * FROM prize_wallet_ledger')).rows).toHaveLength(0);
});
it('preserves total winnings after banking and reserves exactly the 500 withdrawal', async () => {
  await bank(); await withdraw();
  expect(await summary()).toMatchObject({ totalWon: 1500, balance: 1000, unbanked: 0, reserved: 500, delivered: 0 });
});
it('counts a confirmed 500 delivery once, without counting the banked prize twice', async () => {
  await complete(); await as(player);
  expect(await summary()).toMatchObject({ totalWon: 1500, balance: 1000, reserved: 0, delivered: 500 });
});
it('refunds a rejected request without inflating lifetime winnings', async () => {
  await bank(); const id = await withdraw(); await as(admin); await decide(id, 'reject'); await as(player);
  expect(await summary()).toMatchObject({ totalWon: 1500, balance: 1500, reserved: 0, delivered: 0 });
});
it('keeps direct legacy deliveries in the total but not the available balance', async () => {
  await as(admin); await db.query('SELECT mark_game_prize_delivered($1)', [prize]); await as(player);
  expect(await summary()).toMatchObject({ totalWon: 1500, balance: 0, unbanked: 0, delivered: 1500 });
});
it('excludes piano vouchers and DEMO results from real totals', async () => {
  await db.exec(`INSERT INTO game_prizes(user_id,game,diamonds,prize_label) VALUES('${player}','piano-tiles',6000,'Voucher'),('${player}','russian-draughts',6000,NULL);`);
  const s = await summary(); expect(s.totalWon).toBe(1500); expect(s.unbanked).toBe(1500); expect(s.vouchers).toHaveLength(1);
});
it('totals all 121 winnings rather than only the first 100 displayed prizes', async () => {
  await db.exec(`INSERT INTO game_prizes(user_id,game,diamonds,source_key) SELECT '${player}','diamond-racing',110,'race:'||n FROM generate_series(1,120) n;`);
  const s = await summary(); expect(s.totalWon).toBe(14700); expect(s.unbanked).toBe(14700); expect(s.prizes).toHaveLength(100);
});
it('deduplicates supplier source orders and excludes them from bankable prizes', async () => {
  await db.exec(`INSERT INTO game_reward_orders VALUES('${player}','source',1500,'pending'),('${player}','older-wheel',110,'delivered');`);
  expect(await summary()).toMatchObject({ totalWon: 1610, unbanked: 0, managedPending: 1500, delivered: 110, prizes: [] });
});
it('recognizes supplier-delivered sources even when the legacy prize is pending', async () => {
  await db.exec(`INSERT INTO game_reward_orders VALUES('${player}','source',1500,'delivered');`);
  expect(await summary()).toMatchObject({ totalWon: 1500, delivered: 1500, unbanked: 0, managedPending: 0 });
});
it('scopes totals to the signed-in owner and rejects signed-out or banned reads', async () => {
  await as(peer); expect((await summary()).totalWon).toBe(0);
  await as(blocked); await expect(summary()).rejects.toThrow('Unauthorized');
  await as(''); await expect(summary()).rejects.toThrow('Unauthorized');
});
it('does not broadcast a requested or claimed withdrawal', async () => {
  await bank(); const id = await withdraw(); expect(await deliveries()).toHaveLength(0);
  await as(admin); await decide(id, 'claim'); expect(await deliveries()).toHaveLength(0);
});
it('does not broadcast a rejected withdrawal', async () => {
  await bank(); const id = await withdraw(); await as(admin); await decide(id, 'reject'); expect(await deliveries()).toHaveLength(0);
});
it('queues confirmed 500-diamond RO/RU announcements to all linked non-banned players only', async () => {
  await complete();
  const rows = await deliveries(); expect(rows.map(r => r.user_id)).toEqual([player, peer]);
  for (const row of rows) {
    expect(row.body_ro).toContain('Câștigător a extras 500 diamante');
    expect(row.body_ru).toContain('Câștigător вывел(а) 500 алмазов');
    expect(row.body_ro).not.toContain('10001'); expect(row.body_ro).not.toContain('receipt');
  }
});
it('never queues duplicate announcements on repeated admin completion or status update', async () => {
  const id = await complete(); expect(await decide(id, 'complete')).toBe(false);
  await db.query("UPDATE prize_withdrawals SET status='delivered' WHERE id=$1", [id]);
  expect(await deliveries()).toHaveLength(2);
});
it('rechecks recipient linking and ban state when a queued alert is claimed', async () => {
  const id = await complete();
  await db.exec(`DELETE FROM telegram_links WHERE user_id='${peer}'; UPDATE profiles SET banned=true WHERE id='${player}'; UPDATE telegram_deliveries SET status='sending';`);
  expect((await deliveries()).map(r => r.status)).toEqual(['skipped', 'skipped']);
  expect((await db.query('SELECT withdrawal_telegram_allowed($1,$2,101) AS ok', [id, player])).rows).toEqual([{ ok: false }]);
});
it('rejects forged announcements for undelivered sources', async () => {
  await bank(); const id = await withdraw();
  await db.query("INSERT INTO telegram_deliveries(user_id,chat_id,event_key,withdrawal_id) VALUES($1,101,'forged',$2)", [player, id]);
  expect(await deliveries()).toHaveLength(0);
});
it('players cannot write the delivery queue or call its service-only authorization', async () => {
  await db.exec('SET ROLE authenticated');
  try {
    await expect(db.query("INSERT INTO telegram_deliveries(user_id,chat_id,event_key) VALUES($1,101,'forged')", [player])).rejects.toThrow('permission denied');
    await expect(db.query('SELECT withdrawal_telegram_allowed($1,$2,101)', [prize, player])).rejects.toThrow('permission denied');
  } finally { await db.exec('RESET ROLE'); }
});

type PlayerPage = {total:number;nextOffset:number|null;players:{id:string;nickname:string|null;totalWon:number}[]};
async function playerPage(query='',offset=0) {
  const row=(await db.query<{page:PlayerPage}>('SELECT wallet_players($1,$2) AS page',[query,offset])).rows[0];
  if(!row)throw Error('Missing player page');return row.page;
}
it('lists all non-banned players including zero winners with actual 1500 winnings',async()=>{
  const page=await playerPage();
  expect(page.total).toBe(3);expect(page.players).toHaveLength(3);
  expect(page.players.find(p=>p.id===player)?.totalWon).toBe(1500);
  expect(page.players.find(p=>p.id===peer)?.totalWon).toBe(0);
  expect(page.players.some(p=>p.id===blocked)).toBe(false);
});
it('community totals equal own lifetime totals before and after banking and a 500 withdrawal',async()=>{
  await bank();await withdraw();
  expect((await playerPage()).players.find(p=>p.id===player)?.totalWon).toBe(1500);
  expect((await summary()).totalWon).toBe(1500);
});
it('community totals exclude vouchers and demo diamonds and count supplier sources once',async()=>{
  await db.exec(`INSERT INTO game_prizes(user_id,game,diamonds,prize_label) VALUES('${player}','piano-tiles',6000,'Voucher'),('${player}','russian-draughts',6000,NULL);
  INSERT INTO game_reward_orders VALUES('${player}','source',1500,'pending'),('${player}','older-wheel',110,'delivered');`);
  expect((await playerPage()).players.find(p=>p.id===player)?.totalWon).toBe(1610);
});
it('searches public nickname or UID and never returns private wallet fields',async()=>{
  const byUid=await playerPage('10001');expect(byUid.total).toBe(1);
  expect((await playerPage('Игрок')).players.map(p=>p.id)).toEqual([peer]);
  expect(Object.keys(byUid.players[0]??{}).sort()).toEqual(['avatar','id','level','nickname','region','totalWon','uid']);
});
it('paginates beyond 40 players without duplicates or losing zero winners',async()=>{
  await db.exec(`INSERT INTO profiles(id,ff_nickname) SELECT gen_random_uuid(),'Zero '||lpad(n::text,3,'0') FROM generate_series(1,80)n;`);
  const a=await playerPage(),b=await playerPage('',40),c=await playerPage('',80);
  expect(a.total).toBe(83);expect(a.players).toHaveLength(40);expect(a.nextOffset).toBe(40);
  expect(b.nextOffset).toBe(80);expect(c.players).toHaveLength(3);expect(c.nextOffset).toBeNull();
  expect(new Set([...a.players,...b.players,...c.players].map(p=>p.id)).size).toBe(83);
});
it('only allows connected non-banned players to see the community projection',async()=>{
  await as(blocked);await expect(playerPage()).rejects.toThrow('Unauthorized');
  await as('');await expect(playerPage()).rejects.toThrow('Unauthorized');
  await as(peer);await db.exec('SET ROLE authenticated');
  try {expect((await playerPage()).total).toBe(3);}finally{await db.exec('RESET ROLE');}
  await db.exec('SET ROLE anon');
  try {await expect(playerPage()).rejects.toThrow('permission denied');}finally{await db.exec('RESET ROLE');}
});

const activityClaim = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
async function activity(status = 'pending') {
  await db.query('INSERT INTO activity_claims(id,user_id,ff_uid,status) VALUES($1,$2,$3,$4)', [activityClaim, player, '10001', status]);
}
async function bankActivity() { return db.query("SELECT wallet_bank_reward($1,'activity') AS ok", [activityClaim]); }

it('shows the existing 110-diamond flame reward in unsaved prizes and community winnings', async () => {
  await activity();
  expect(await summary()).toMatchObject({ totalWon: 1610, balance: 0, unbanked: 1610 });
  expect((await summary()).prizes).toContainEqual(expect.objectContaining({ id: activityClaim, game: 'activity-calendar', source: 'activity', diamonds: 110 }));
  expect((await playerPage()).players.find(p => p.id === player)?.totalWon).toBe(1610);
});
it('saves the flame reward exactly once and preserves its lifetime total', async () => {
  await activity(); await bankActivity(); await bankActivity();
  expect(await summary()).toMatchObject({ totalWon: 1610, balance: 110, unbanked: 1500 });
  expect((await db.query('SELECT amount FROM prize_wallet_ledger WHERE activity_claim_id=$1', [activityClaim])).rows).toEqual([{ amount: 110 }]);
  expect((await db.query("SELECT action FROM activity_audit WHERE claim_id=$1", [activityClaim])).rows).toEqual([{ action: 'wallet_banked' }]);
});
it('does not allow another player to bank the flame reward', async () => {
  await activity(); await as(peer);
  await expect(bankActivity()).rejects.toThrow('Prize unavailable');
  expect((await summary()).balance).toBe(0);
});
it('does not allow banned or signed-out callers to save a reward', async () => {
  await activity(); await as(blocked); await expect(bankActivity()).rejects.toThrow('Unauthorized');
  await as(''); await expect(bankActivity()).rejects.toThrow('Unauthorized');
});
it('cannot separately deliver or reject an activity reward after banking', async () => {
  await activity(); await bankActivity(); await as(admin);
  await expect(db.query("SELECT activity_decide($1,'delivered','receipt')", [activityClaim])).rejects.toThrow('Prize already in wallet');
  await expect(db.query("SELECT activity_decide($1,'rejected','')", [activityClaim])).rejects.toThrow('Prize already in wallet');
  await as(player); expect((await summary()).balance).toBe(110);
});
it('cannot bank an activity reward after the administrator starts reviewing it', async () => {
  await activity('review');
  await expect(bankActivity()).rejects.toThrow('Prize unavailable');
  expect(await summary()).toMatchObject({ balance: 0, unbanked: 1500, managedPending: 110 });
});
it('counts a previously delivered flame prize without making it bankable again', async () => {
  await activity('delivered');
  expect(await summary()).toMatchObject({ totalWon: 1610, delivered: 110, balance: 0, unbanked: 1500 });
  await expect(bankActivity()).rejects.toThrow('Prize unavailable');
});
it('does not count a rejected activity claim as a won prize', async () => {
  await activity('rejected');
  expect((await summary()).totalWon).toBe(1500);
  expect((await playerPage()).players.find(p => p.id === player)?.totalWon).toBe(1500);
  await expect(bankActivity()).rejects.toThrow('Prize unavailable');
});
it('combines flame and game prizes then reserves only the fixed 500 withdrawal', async () => {
  await activity(); await bankActivity(); await bank(); await withdraw();
  expect(await summary()).toMatchObject({ totalWon: 1610, balance: 1110, unbanked: 0, reserved: 500 });
  expect(await deliveries()).toHaveLength(0);
});
it('keeps a lone 110 flame reward saved until the 500 minimum is reached', async () => {
  await activity(); await bankActivity();
  await expect(withdraw()).rejects.toThrow('Insufficient balance');
  await expect(db.query('SELECT wallet_withdraw(110,$1,$2)', ['10001', crypto.randomUUID()])).rejects.toThrow('Invalid package');
  expect((await summary()).balance).toBe(110);
});
it('rejects forged reward source names and DEMO diamonds through the shared banking function', async () => {
  await activity();
  await expect(db.query("SELECT wallet_bank_reward($1,'tournament')", [activityClaim])).rejects.toThrow('Invalid reward source');
  await db.exec("UPDATE game_prizes SET game='russian-draughts'");
  await expect(bank()).rejects.toThrow('Prize unavailable');
});
it('ordinary players cannot forge the activity saved flag or its source ledger', async () => {
  await activity(); await db.exec('SET ROLE authenticated');
  try {
    await expect(db.exec('UPDATE activity_claims SET wallet_banked=true')).rejects.toThrow('permission denied');
    await expect(db.query("INSERT INTO prize_wallet_ledger(user_id,amount,kind,activity_claim_id) VALUES($1,110,'prize',$2)", [player, activityClaim])).rejects.toThrow('permission denied');
  } finally { await db.exec('RESET ROLE'); }
});