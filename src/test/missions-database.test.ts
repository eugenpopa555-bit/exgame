import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

const db = new PGlite();
const me = '11111111-1111-4111-8111-111111111111', other = '22222222-2222-4222-8222-222222222222';
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('app.user',true),'')::uuid$$;
    CREATE TABLE profiles(id uuid PRIMARY KEY);
    CREATE TABLE coin_wallets(user_id uuid PRIMARY KEY, balance integer NOT NULL DEFAULT 0 CHECK (balance >= 0), updated_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE coin_ledger(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, amount integer NOT NULL, kind text NOT NULL CONSTRAINT coin_ledger_kind_check CHECK (kind IN ('training','stake','win','refund')), room_id uuid, created_at timestamptz NOT NULL DEFAULT now());
    CREATE FUNCTION coin_move(_user uuid, _amount integer, _kind text, _room uuid) RETURNS integer LANGUAGE plpgsql AS $f$ DECLARE b integer; BEGIN
      INSERT INTO public.coin_wallets(user_id, balance) VALUES (_user, 0) ON CONFLICT (user_id) DO NOTHING;
      UPDATE public.coin_wallets SET balance = balance + _amount WHERE user_id = _user RETURNING balance INTO b;
      INSERT INTO public.coin_ledger(user_id, amount, kind, room_id) VALUES (_user, _amount, _kind, _room); RETURN b; END $f$;
    CREATE TABLE social_items(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, kind text, mime text, status text, published_at timestamptz);
    CREATE TABLE social_interactions(item_id uuid, user_id uuid, kind text, created_at timestamptz DEFAULT now());
    CREATE TABLE friendships(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), requester_id uuid, addressee_id uuid, status text, created_at timestamptz DEFAULT now(), responded_at timestamptz);
    CREATE TABLE social_comments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, deleted boolean DEFAULT false, created_at timestamptz DEFAULT now());
    CREATE TABLE player_follows(follower_id uuid, followed_id uuid, created_at timestamptz DEFAULT now());`);
  await db.exec(readFileSync('drizzle/migrations/0176_daily_missions.sql', 'utf8'));
  await db.exec(readFileSync('drizzle/migrations/0178_mission_friends_include_follows.sql', 'utf8'));
});
beforeEach(async () => {
  await db.exec(`RESET ROLE; DELETE FROM mission_days; DELETE FROM coin_ledger; DELETE FROM coin_wallets; DELETE FROM social_interactions; DELETE FROM social_items; DELETE FROM friendships; DELETE FROM player_follows; DELETE FROM profiles;
    INSERT INTO profiles(id) VALUES('${me}'),('${other}');`);
});
afterAll(() => db.close());
const pay = async (group: string, coins: number) => (await db.query<{ b: number | null }>('SELECT mission_pay($1,$2,$3) AS b', [me, group, coins])).rows[0]!.b;
const balance = async () => (await db.query<{ balance: number }>('SELECT balance FROM coin_wallets WHERE user_id=$1', [me])).rows[0]?.balance ?? 0;

it('pays each group once a day and puts the coins in the bank as a mission', async () => {
  expect(await pay('ff', 50)).toBe(50);
  expect(await pay('ff', 50)).toBeNull();
  expect(await pay('ex', 20)).toBe(70);
  expect(await pay('ex', 20)).toBeNull();
  expect(await balance()).toBe(70);
  expect((await db.query<{ kind: string; amount: number }>('SELECT kind, amount FROM coin_ledger ORDER BY amount')).rows).toEqual([{ kind: 'mission', amount: 20 }, { kind: 'mission', amount: 50 }]);
});
it('pays again on a new day', async () => {
  expect(await pay('ff', 50)).toBe(50);
  await db.exec(`UPDATE mission_days SET day = day - 1`);
  expect(await pay('ff', 50)).toBe(100);
});
it('refuses unknown groups and absurd amounts', async () => {
  await expect(pay('vip', 50)).rejects.toThrow('Invalid claim');
  await expect(pay('ff', 100000)).rejects.toThrow('Invalid claim');
  expect(await balance()).toBe(0);
});
it('players can neither pay themselves nor write their mission rows', async () => {
  await db.exec(`SELECT set_config('app.user','${me}',false); SET ROLE authenticated`);
  await expect(db.query('SELECT mission_pay($1,$2,$3)', [me, 'ff', 50])).rejects.toThrow('permission denied');
  await expect(db.query('SELECT mission_counts($1)', [me])).rejects.toThrow('permission denied');
  await expect(db.exec(`INSERT INTO mission_days(user_id, day, ff_kills_base, ff_kills) VALUES('${me}', current_date, 0, 99)`)).rejects.toThrow('permission denied');
});
it('counts only what the player did today, and not likes on their own posts', async () => {
  await db.exec(`INSERT INTO social_items(id,user_id,kind,mime,status,published_at) VALUES
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','${me}','post','video/mp4','published',now()),
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2','${me}','post','video/mp4','published',now() - interval '3 days'),
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3','${me}','post','video/mp4','draft',now()),
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4','${me}','story','image/jpeg','published',now()),
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5','${other}','post','video/mp4','published',now());
    INSERT INTO social_interactions(item_id,user_id,kind) VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5','${me}','like'),('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','${me}','like'),('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5','${me}','repost');
    INSERT INTO friendships(requester_id,addressee_id,status) VALUES ('${me}','${other}','pending');`);
  const counts = (await db.query<{ c: Record<string, unknown> }>('SELECT mission_counts($1) AS c', [me])).rows[0]!.c;
  expect(counts).toMatchObject({ videos: 1, stories: 1, likes: 1, friends: 1, comments: 0, follows: 0 });
});

it('counts a player followed today toward the add-friends mission', async () => {
  await db.exec(`INSERT INTO player_follows(follower_id, followed_id) VALUES ('${me}', '${other}')`);
  const counts = (await db.query<{ c: Record<string, unknown> }>('SELECT mission_counts($1) AS c', [me])).rows[0]!.c;
  expect(counts).toMatchObject({ friends: 1, follows: 1 });
});

it('counts a followed friend only once when a request was sent to the same player today', async () => {
  await db.exec(`INSERT INTO player_follows(follower_id, followed_id) VALUES ('${me}', '${other}');
    INSERT INTO friendships(requester_id, addressee_id, status) VALUES ('${me}', '${other}', 'pending')`);
  const counts = (await db.query<{ c: Record<string, unknown> }>('SELECT mission_counts($1) AS c', [me])).rows[0]!.c;
  expect(counts).toMatchObject({ friends: 1, follows: 1 });
});
