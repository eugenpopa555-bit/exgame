import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

const db = new PGlite();
const host = '11111111-1111-4111-8111-111111111111', guest = '22222222-2222-4222-8222-222222222222';
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('app.user',true),'')::uuid$$;
    CREATE TABLE profiles(id uuid PRIMARY KEY,banned boolean DEFAULT false,ff_nickname text,avatar_url text);
    CREATE TABLE game_schedules(game text PRIMARY KEY,visible boolean DEFAULT true);
    INSERT INTO game_schedules(game) VALUES('russian-draughts');
    CREATE FUNCTION game_is_open(_game text) RETURNS boolean LANGUAGE sql AS $$SELECT true$$;
    CREATE TABLE game_plays(user_id uuid,game_id text,PRIMARY KEY(user_id,game_id));
    CREATE TABLE draughts_rooms(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),host_id uuid NOT NULL,black_id uuid,status text NOT NULL DEFAULT 'waiting',winner_id uuid,result text,created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now());
    CREATE TABLE draughts_members(room_id uuid,user_id uuid,role text,status text DEFAULT 'accepted',nickname text,avatar text,PRIMARY KEY(room_id,user_id));
    CREATE TABLE reaction_trainings(user_id uuid,day date,hits smallint,avg_ms integer,PRIMARY KEY(user_id,day));
    CREATE TABLE reaction_training_planned(user_id uuid PRIMARY KEY);
    CREATE FUNCTION draughts_action(_action text) RETURNS uuid LANGUAGE plpgsql AS $f$ DECLARE me uuid:=auth.uid(); rid uuid; BEGIN SELECT d.id INTO rid FROM public.draughts_rooms d WHERE d.status='waiting' AND d.black_id IS NULL AND d.host_id<>me LIMIT 1; RETURN rid; END $f$;`);
  await db.exec(readFileSync('drizzle/migrations/0175_coin_bank_and_draughts_stakes.sql', 'utf8'));
});
beforeEach(async () => {
  await db.exec(`DELETE FROM coin_ledger;DELETE FROM draughts_members;DELETE FROM draughts_rooms;DELETE FROM coin_wallets;DELETE FROM reaction_trainings;DELETE FROM profiles;
    INSERT INTO profiles(id) VALUES('${host}'),('${guest}');
    INSERT INTO coin_wallets(user_id,balance) VALUES('${host}',5),('${guest}',4);`);
});
afterAll(() => db.close());
async function as(user: string) { await db.query("SELECT set_config('app.user',$1,false)", [user]); }
async function coins(user: string) { return (await db.query<{ balance: number }>('SELECT balance FROM coin_wallets WHERE user_id=$1', [user])).rows[0]!.balance; }
async function match(user: string, stake: number) { await as(user); return (await db.query<{ id: string }>('SELECT draughts_coin_match($1) AS id', [stake])).rows[0]!.id; }

it('takes the stake from both at START and gives the winner everything', async () => {
  const room = await match(host, 3);
  expect(await match(guest, 3)).toBe(room);
  expect(await coins(host)).toBe(5);
  await db.query("UPDATE draughts_rooms SET status='playing' WHERE id=$1", [room]);
  expect([await coins(host), await coins(guest)]).toEqual([2, 1]);
  await db.query("UPDATE draughts_rooms SET status='finished',winner_id=$2,result='board' WHERE id=$1", [room, guest]);
  expect([await coins(host), await coins(guest)]).toEqual([2, 7]);
  // A later update of the finished room never pays twice.
  await db.query('UPDATE draughts_rooms SET updated_at=now() WHERE id=$1', [room]);
  expect(await coins(guest)).toBe(7);
});
it('returns both stakes on a draw', async () => {
  const room = await match(host, 2); await match(guest, 2);
  await db.query("UPDATE draughts_rooms SET status='playing' WHERE id=$1", [room]);
  await db.query("UPDATE draughts_rooms SET status='finished',result='draw' WHERE id=$1", [room]);
  expect([await coins(host), await coins(guest)]).toEqual([5, 4]);
});
it('refuses a stake the player does not own', async () => {
  await expect(match(guest, 5)).rejects.toThrow(/Not enough coins/);
  const room = await match(host, 5);
  // An invited guest with too few coins cannot start the game, and nobody loses coins.
  await db.query("UPDATE draughts_rooms SET black_id=$2 WHERE id=$1", [room, guest]);
  await expect(db.query("UPDATE draughts_rooms SET status='playing' WHERE id=$1", [room])).rejects.toThrow(/Not enough coins/);
  expect([await coins(host), await coins(guest)]).toEqual([5, 4]);
});
it('keeps free DEMO matchmaking out of coin rooms', async () => {
  await match(host, 1);
  await as(guest);
  expect((await db.query<{ id: string | null }>("SELECT draughts_action('match') AS id")).rows[0]!.id).toBeNull();
});
it('puts the caught coins in the bank once a day', async () => {
  await as(host);
  await db.query('SELECT reaction_training_finish(9, 400)');
  await db.query('SELECT reaction_training_finish(10, 300)');
  expect(await coins(host)).toBe(14);
});
