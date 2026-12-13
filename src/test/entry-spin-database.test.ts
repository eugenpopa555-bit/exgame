import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

const db = new PGlite();
const player = '11111111-1111-4111-8111-111111111111', other = '22222222-2222-4222-8222-222222222222';
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('app.user',true),'')::uuid$$;
    CREATE TABLE profiles(id uuid PRIMARY KEY,banned boolean DEFAULT false,avatar_url text);
    CREATE TABLE prize_wallets(user_id uuid PRIMARY KEY,balance integer NOT NULL DEFAULT 0 CHECK(balance>=0));
    CREATE TABLE prize_wallet_ledger(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,amount integer,kind text CONSTRAINT prize_wallet_ledger_kind_check CHECK(kind IN('prize','withdrawal','refund')));`);
  await db.exec(readFileSync('drizzle/migrations/0165_entry_daily_spin.sql', 'utf8'));
  await db.exec(readFileSync('drizzle/migrations/0167_entry_spin_planned_outcome.sql', 'utf8'));
  await db.exec(readFileSync('drizzle/migrations/0168_entry_spin_badges.sql', 'utf8'));
  await db.exec(readFileSync('drizzle/migrations/0170_entry_spin_gift_queue.sql', 'utf8'));
});
beforeEach(async () => {
  await db.exec(`DELETE FROM prize_wallet_ledger;DELETE FROM entry_spin_planned;DELETE FROM player_badges;DELETE FROM entry_spins;DELETE FROM entry_spin_cards;DELETE FROM prize_wallets;DELETE FROM profiles;
    INSERT INTO profiles(id) VALUES('${player}'),('${other}');
    UPDATE entry_spin_settings SET enabled=true,pct_one=0,pct_five=0,pct_ten=100,pct_box=0;`);
  await as(player);
});
afterAll(() => db.close());
async function as(user: string) { await db.query("SELECT set_config('app.user',$1,false)", [user]); }
async function take(paid = false) { return (await db.query<{ r: { outcome: string; diamonds: number; card: string | null; badge: string | null; days: number | null; balance: number } }>('SELECT entry_spin_take($1) AS r', [paid])).rows[0]!.r; }
async function balance(user = player) { return (await db.query<{ balance: number }>('SELECT balance FROM prize_wallets WHERE user_id=$1', [user])).rows[0]?.balance ?? 0; }
async function chances(one: number, five: number, ten: number, box: number) { await db.exec(`UPDATE entry_spin_settings SET pct_one=${one},pct_five=${five},pct_ten=${ten},pct_box=${box}`); }

it('the free spin pays the won diamonds into the wallet and works only once a day', async () => {
  expect(await take()).toMatchObject({ outcome: 'd10', diamonds: 10, balance: 10 });
  await expect(take()).rejects.toThrow(/Already spun/);
  expect(await balance()).toBe(10);
  expect((await db.query("SELECT amount,kind FROM prize_wallet_ledger")).rows).toEqual([{ amount: 10, kind: 'entry_spin' }]);
});

it('a new day gives a new free spin', async () => {
  await take();
  await db.exec("UPDATE entry_spins SET day=day-1");
  expect((await take()).balance).toBe(20);
});

it('with all chances at zero the spin wins nothing and the wallet is untouched', async () => {
  await chances(0, 0, 0, 0);
  expect(await take()).toMatchObject({ outcome: 'none', diamonds: 0, balance: 0 });
  expect((await db.query('SELECT 1 FROM prize_wallet_ledger')).rows).toHaveLength(0);
});

it('the second spin costs 100 diamonds, needs the free spin first and happens once', async () => {
  await db.exec(`INSERT INTO prize_wallets VALUES('${player}',150)`);
  await expect(take(true)).rejects.toThrow(/Free spin first/);
  await chances(0, 0, 0, 0);
  await take();
  await chances(0, 100, 0, 0);
  expect(await take(true)).toMatchObject({ outcome: 'd5', diamonds: 5, balance: 55 });
  await expect(take(true)).rejects.toThrow(/Already spun/);
  expect(await balance()).toBe(55);
});

it('the second spin is refused without 100 diamonds and charges nothing', async () => {
  await db.exec(`INSERT INTO prize_wallets VALUES('${player}',99)`);
  await chances(0, 0, 0, 0);
  await take();
  await expect(take(true)).rejects.toThrow(/Insufficient balance/);
  expect(await balance()).toBe(99);
});

it('skipping the paid spin charges nothing and closes the offer for the day', async () => {
  await db.exec(`INSERT INTO prize_wallets VALUES('${player}',300)`);
  await take();
  await db.query('SELECT entry_spin_skip()');
  await expect(take(true)).rejects.toThrow(/Already spun/);
  expect(await balance()).toBe(310);
});

it('a box gives a footballer photo only its owner can put on the profile', async () => {
  await chances(0, 0, 0, 0);
  await db.exec(`INSERT INTO entry_spin_planned(user_id,outcome,content) VALUES('${player}','box','card')`);
  const won = await take();
  expect(won.outcome).toBe('box');
  expect(won.card).toBeTruthy();
  await db.query('UPDATE profiles SET avatar_url=$1 WHERE id=$2', [`football-card:${won.card}`, player]);
  await expect(db.query('UPDATE profiles SET avatar_url=$1 WHERE id=$2', [`football-card:${won.card}`, other])).rejects.toThrow(/Card not owned/);
});

it('a banned or signed-out caller cannot spin, and a switched-off spin is closed', async () => {
  await db.exec(`UPDATE profiles SET banned=true WHERE id='${other}'`);
  await as(other);
  await expect(take()).rejects.toThrow(/Unauthorized/);
  await as('');
  await expect(take()).rejects.toThrow(/Unauthorized/);
  await as(player);
  await db.exec('UPDATE entry_spin_settings SET enabled=false');
  await expect(take()).rejects.toThrow(/Spin closed/);
});

it('an outcome the owner planned for a player is used once, then the chances apply again', async () => {
  await chances(0, 0, 0, 0);
  await db.exec(`INSERT INTO entry_spin_planned(user_id,outcome) VALUES('${player}','box')`);
  await as(other);
  expect((await take()).outcome).toBe('none');
  await as(player);
  expect((await take()).outcome).toBe('box');
  await db.exec('UPDATE entry_spins SET day=day-1');
  expect((await take()).outcome).toBe('none');
});

it('a box never gives the same footballer photo twice; with every photo owned it gives a timed badge', async () => {
  await chances(0, 0, 0, 100);
  const cards = new Set<string>();
  for (let day = 0; day < 60 && cards.size < 10; day++) {
    const won = await take();
    if (won.card) { expect(cards.has(won.card)).toBe(false); cards.add(won.card); }
    else expect(['verified', 'vip']).toContain(won.badge);
    // Each used day gets its own past date, so the move never depends on row order.
    await db.exec(`UPDATE entry_spins SET day=date '2000-01-01'-${day} WHERE day>date '2001-01-01'`);
  }
  expect(cards.size).toBe(10);
  const last = await take();
  expect(last.card).toBeNull();
  expect(['verified', 'vip']).toContain(last.badge);
  expect([5, 7, 30]).toContain(last.days);
});

it('the same badge won again adds its days to the time left', async () => {
  await chances(0, 0, 0, 0);
  await db.exec(`INSERT INTO entry_spin_planned(user_id,outcome,content) VALUES('${player}','box','verified')`);
  expect(await take()).toMatchObject({ outcome: 'box', badge: 'verified', days: 5, card: null });
  await db.exec(`UPDATE entry_spins SET day=day-1; INSERT INTO entry_spin_planned(user_id,outcome,content) VALUES('${player}','box','verified')`);
  await take();
  const left = (await db.query<{ days: number }>("SELECT round(extract(epoch FROM expires_at-now())/86400)::int AS days FROM player_badges WHERE user_id=$1 AND kind='verified'", [player])).rows[0]!.days;
  expect(left).toBe(10);
});

it('planned gift spins are used in order, stay free after today\'s spins and end with the queue', async () => {
  await chances(0, 0, 0, 0);
  expect((await take()).outcome).toBe('none');
  await db.query('SELECT entry_spin_skip()');
  await db.exec(`INSERT INTO entry_spin_planned(user_id,turn,outcome,content) VALUES('${player}',2,'box','verified'),('${player}',1,'box','card')`);
  const status = async () => (await db.query<{ r: { freeDone: boolean; paidDone: boolean } }>('SELECT entry_spin_status() AS r')).rows[0]!.r;
  expect(await status()).toMatchObject({ freeDone: false, paidDone: true });
  const first = await db.query<{ r: { card: string | null; badge: string | null; freeDone: boolean; cost: number } }>('SELECT entry_spin_take(false) AS r');
  expect(first.rows[0]!.r).toMatchObject({ badge: null, freeDone: false, cost: 0 });
  expect(first.rows[0]!.r.card).toBeTruthy();
  const second = await db.query<{ r: { card: string | null; badge: string | null; freeDone: boolean } }>('SELECT entry_spin_take(false) AS r');
  expect(second.rows[0]!.r).toMatchObject({ card: null, badge: 'verified', freeDone: true });
  expect(await status()).toMatchObject({ freeDone: true, paidDone: true });
  await expect(take()).rejects.toThrow(/Already spun/);
  expect(await balance()).toBe(0);
});
