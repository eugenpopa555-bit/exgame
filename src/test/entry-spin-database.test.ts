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
});
beforeEach(async () => {
  await db.exec(`DELETE FROM prize_wallet_ledger;DELETE FROM entry_spin_planned;DELETE FROM entry_spins;DELETE FROM entry_spin_cards;DELETE FROM prize_wallets;DELETE FROM profiles;
    INSERT INTO profiles(id) VALUES('${player}'),('${other}');
    UPDATE entry_spin_settings SET enabled=true,pct_one=0,pct_five=0,pct_ten=100,pct_box=0;`);
  await as(player);
});
afterAll(() => db.close());
async function as(user: string) { await db.query("SELECT set_config('app.user',$1,false)", [user]); }
async function take(paid = false) { return (await db.query<{ r: { outcome: string; diamonds: number; card: string | null; balance: number } }>('SELECT entry_spin_take($1) AS r', [paid])).rows[0]!.r; }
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
  await chances(0, 0, 0, 100);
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
