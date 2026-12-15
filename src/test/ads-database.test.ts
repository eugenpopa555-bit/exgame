import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

const db = new PGlite();
const player = '11111111-1111-4111-8111-111111111111', other = '22222222-2222-4222-8222-222222222222';
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('app.user',true),'')::uuid$$;
    CREATE TABLE profiles(id uuid PRIMARY KEY,banned boolean DEFAULT false);
    CREATE TABLE coin_wallets(user_id uuid PRIMARY KEY,balance integer NOT NULL DEFAULT 0,updated_at timestamptz DEFAULT now());
    CREATE TABLE coin_ledger(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,amount integer,kind text CONSTRAINT coin_ledger_kind_check CHECK(kind IN('training')),room_id uuid);
    CREATE FUNCTION coin_move(_user uuid,_amount integer,_kind text,_room uuid) RETURNS integer LANGUAGE plpgsql AS $$DECLARE b integer; BEGIN
      INSERT INTO public.coin_wallets(user_id,balance) VALUES(_user,0) ON CONFLICT DO NOTHING;
      UPDATE public.coin_wallets SET balance=balance+_amount WHERE user_id=_user RETURNING balance INTO b;
      INSERT INTO public.coin_ledger(user_id,amount,kind,room_id) VALUES(_user,_amount,_kind,_room); RETURN b; END$$;`);
  await db.exec(readFileSync('drizzle/migrations/0187_ads.sql', 'utf8'));
});
beforeEach(async () => {
  await db.exec(`DELETE FROM ad_entry_rewards;DELETE FROM coin_ledger;DELETE FROM coin_wallets;DELETE FROM profiles;
    INSERT INTO profiles(id) VALUES('${player}'),('${other}');
    UPDATE ad_settings SET enabled=true,entry_enabled=true,entry_coins=100;`);
});
afterAll(() => db.close());
const claim = async (user = player) => (await db.query<{ r: { paid: boolean; coins: number } }>('SELECT ad_entry_claim($1) AS r', [user])).rows[0]!.r;
const coins = async (user = player) => (await db.query<{ balance: number }>('SELECT balance FROM coin_wallets WHERE user_id=$1', [user])).rows[0]?.balance ?? 0;

it('two entry ads pay 100 coins into the bank, only once a day', async () => {
  expect(await claim()).toMatchObject({ paid: true, coins: 100 });
  expect(await coins()).toBe(100);
  expect(await claim()).toMatchObject({ paid: false, coins: 0 });
  expect(await coins()).toBe(100);
  expect(await claim(other)).toMatchObject({ paid: true, coins: 100 });
});
it('pays nothing while the owner has ads or the entry ads switched off', async () => {
  await db.exec('UPDATE ad_settings SET entry_enabled=false');
  expect(await claim()).toMatchObject({ paid: false });
  await db.exec('UPDATE ad_settings SET entry_enabled=true,enabled=false');
  expect(await claim()).toMatchObject({ paid: false });
  expect(await coins()).toBe(0);
});
it('pays the amount the owner set and refuses a banned player', async () => {
  await db.exec(`UPDATE ad_settings SET entry_coins=40; UPDATE profiles SET banned=true WHERE id='${other}'`);
  expect(await claim()).toMatchObject({ paid: true, coins: 40 });
  await expect(claim(other)).rejects.toThrow(/Invalid player/);
});
