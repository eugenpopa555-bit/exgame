import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

const db = new PGlite();
const player = '11111111-1111-4111-8111-111111111111', other = '22222222-2222-4222-8222-222222222222';
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('app.user',true),'')::uuid$$;
    CREATE TABLE profiles(id uuid PRIMARY KEY,banned boolean DEFAULT false);
    CREATE TABLE prize_wallets(user_id uuid PRIMARY KEY,balance integer NOT NULL DEFAULT 0 CHECK(balance>=0));
    CREATE TABLE prize_wallet_ledger(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,amount integer,kind text CONSTRAINT prize_wallet_ledger_kind_check CHECK(kind IN('prize','withdrawal','refund','entry_spin','entry_spin_cost')));`);
  await db.exec(readFileSync('drizzle/migrations/0171_ticket_cube.sql', 'utf8'));
});
beforeEach(async () => {
  await db.exec(`DELETE FROM prize_wallet_ledger;DELETE FROM ticket_exchanges;DELETE FROM ticket_cube_planned;DELETE FROM ticket_cube_spins;DELETE FROM ticket_wallets;DELETE FROM prize_wallets;DELETE FROM profiles;
    INSERT INTO profiles(id) VALUES('${player}'),('${other}');
    UPDATE ticket_cube_settings SET enabled=true,pct_two=0,pct_three=0,pct_four=0,pct_five=0;`);
  await as(player);
});
afterAll(() => db.close());
async function as(user: string) { await db.query("SELECT set_config('app.user',$1,false)", [user]); }
type Take = { won: number; tickets: number; done: boolean };
async function take() { return (await db.query<{ r: Take }>('SELECT ticket_cube_take() AS r')).rows[0]!.r; }
async function exchange(lots: number) { return (await db.query<{ r: { spent: number; diamonds: number; tickets: number; wallet: number } }>('SELECT ticket_exchange($1) AS r', [lots])).rows[0]!.r; }
async function status() { return (await db.query<{ r: { done: boolean; tickets: number } }>('SELECT ticket_cube_status() AS r')).rows[0]!.r; }

it('every player gets one ticket a day and cannot open the cube twice', async () => {
  expect(await take()).toEqual({ won: 1, tickets: 1, done: true });
  await expect(take()).rejects.toThrow(/Already opened/);
  expect((await status()).tickets).toBe(1);
});

it('a new day gives a new ticket', async () => {
  await take();
  await db.exec('UPDATE ticket_cube_spins SET day=day-1');
  expect((await status()).done).toBe(false);
  expect((await take()).tickets).toBe(2);
});

it('gives X5 at most, following the owner percentage', async () => {
  await db.exec('UPDATE ticket_cube_settings SET pct_five=100');
  expect((await take()).won).toBe(5);
});

it('10 tickets become 5 diamonds in the wallet, whole lots only', async () => {
  await db.exec(`INSERT INTO ticket_wallets(user_id,balance) VALUES('${player}',25)`);
  expect(await exchange(2)).toEqual({ spent: 20, diamonds: 10, tickets: 5, wallet: 10 });
  await expect(exchange(1)).rejects.toThrow(/Not enough tickets/);
  await expect(exchange(0)).rejects.toThrow(/Invalid amount/);
  expect((await db.query('SELECT amount,kind FROM prize_wallet_ledger')).rows).toEqual([{ amount: 10, kind: 'ticket_exchange' }]);
});

it("never spends another player's tickets", async () => {
  await db.exec(`INSERT INTO ticket_wallets(user_id,balance) VALUES('${other}',50)`);
  await expect(exchange(1)).rejects.toThrow(/Not enough tickets/);
  expect((await db.query<{ balance: number }>(`SELECT balance FROM ticket_wallets WHERE user_id='${other}'`)).rows[0]!.balance).toBe(50);
});

it("an owner-planned opening is used once, even after today's opening", async () => {
  await take();
  await db.exec(`INSERT INTO ticket_cube_planned(user_id,tickets) VALUES('${player}',5)`);
  expect((await status()).done).toBe(false);
  expect(await take()).toEqual({ won: 5, tickets: 6, done: true });
  await expect(take()).rejects.toThrow(/Already opened/);
});

it('a banned or signed-out caller gets nothing', async () => {
  await db.exec(`UPDATE profiles SET banned=true WHERE id='${player}'`);
  await expect(take()).rejects.toThrow(/Unauthorized/);
  await as('');
  await expect(exchange(1)).rejects.toThrow(/Unauthorized/);
});
