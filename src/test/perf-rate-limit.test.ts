import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { addPerfSample, perfAverage, perfBucket, perfErrorRate, perfPercentile, type PerfRow } from '@/lib/perf';

const db = new PGlite();
const a = '11111111-1111-4111-8111-111111111111', admin = '55555555-5555-4555-8555-555555555555';
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth; CREATE SCHEMA extensions;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
    CREATE TYPE app_role AS ENUM('superadmin');
    CREATE FUNCTION has_role(_user_id uuid,_role app_role) RETURNS boolean LANGUAGE sql AS $$ SELECT _user_id='${admin}'::uuid $$;
    CREATE TABLE profiles(id uuid PRIMARY KEY);
    CREATE TABLE direct_messages(id uuid DEFAULT gen_random_uuid(),sender_id uuid,recipient_id uuid,read_at timestamptz,deleted boolean DEFAULT false,created_at timestamptz DEFAULT now());
    CREATE TABLE messages(id uuid DEFAULT gen_random_uuid(),user_id uuid,clan_id uuid); CREATE TABLE kw_lobby_messages(id uuid DEFAULT gen_random_uuid(),user_id uuid,war_id uuid);
    CREATE TABLE friendships(requester_id uuid,addressee_id uuid); CREATE TABLE notifications(war_id uuid,request_id uuid);
    CREATE TABLE api_sync_logs(status text,created_at timestamptz DEFAULT now()); CREATE TABLE kw_participants(user_id uuid); CREATE TABLE race_room_members(user_id uuid);
    CREATE TABLE social_items(user_id uuid); CREATE TABLE social_comments(user_id uuid); CREATE TABLE social_interactions(user_id uuid);
    CREATE TABLE clan_wars(from_clan_id uuid,to_clan_id uuid); CREATE TABLE push_deliveries(user_id uuid,status text); CREATE TABLE telegram_deliveries(notification_id uuid,status text);
    CREATE TABLE app_online_sessions(user_id uuid,session_id uuid,seen_at timestamptz);`);
  await db.exec(readFileSync('drizzle/migrations/0117_performance_monitoring_rate_limits.sql', 'utf8'));
});
afterAll(() => db.close());

it('allows exactly the limit inside one window and refuses the next attempt', async () => {
  const take = async () => (await db.query<{ ok: boolean }>(`SELECT rate_limit_take('scan:x', 3, 3600) ok`)).rows[0]?.ok;
  expect([await take(), await take(), await take(), await take()]).toEqual([true, true, true, false]);
  expect((await db.query<{ ok: boolean }>(`SELECT rate_limit_take('scan:other', 3, 3600) ok`)).rows[0]?.ok).toBe(true);
});

it('stops the 41st chat message in a minute without blocking another player', async () => {
  for (let i = 0; i < 40; i++) await db.query('INSERT INTO direct_messages(sender_id,recipient_id) VALUES($1,$2)', [a, admin]);
  await expect(db.query('INSERT INTO messages(user_id) VALUES($1)', [a])).rejects.toThrow('Rate limited');
  await db.query('INSERT INTO kw_lobby_messages(user_id) VALUES($1)', [admin]);
  expect((await db.query<{ n: number }>('SELECT count(*)::int n FROM direct_messages')).rows[0]?.n).toBe(40);
});

it('players cannot call the limiter or the recorder directly', async () => {
  await db.exec('SET ROLE authenticated');
  await expect(db.query(`SELECT rate_limit_take('k',1,60)`)).rejects.toThrow(/permission denied/);
  await expect(db.query(`SELECT perf_record('[]'::jsonb)`)).rejects.toThrow(/permission denied/);
  await db.exec('RESET ROLE');
});

it('accumulates measurements per minute and shows them only to the superadmin', async () => {
  const row = { name: 'ffProfile', calls: 2, errors: 1, total_ms: 900, max_ms: 700, b0: 1, b1: 0, b2: 1, b3: 0, b4: 0 };
  await db.query('SELECT perf_record($1::jsonb)', [JSON.stringify([row])]);
  await db.query('SELECT perf_record($1::jsonb)', [JSON.stringify([row])]);
  await db.exec(`INSERT INTO app_online_sessions VALUES('${a}',gen_random_uuid(),now()),('${a}',gen_random_uuid(),now()),('${admin}',gen_random_uuid(),now()-interval '5 minutes')`);
  await db.exec(`SELECT set_config('test.uid','${a}',false)`);
  await expect(db.query('SELECT admin_perf_overview()')).rejects.toThrow('Forbidden');
  await db.exec(`SELECT set_config('test.uid','${admin}',false)`);
  const o = (await db.query<{ o: { windows: { h1: { calls: number; errors: number; total_ms: number; max_ms: number } }; online: { users: number; sessions: number; peak_24h: number } } }>('SELECT admin_perf_overview() o')).rows[0]!.o;
  expect(o.windows.h1).toMatchObject({ calls: 4, errors: 2, total_ms: 1800, max_ms: 700 });
  expect(o.online).toMatchObject({ users: 1, sessions: 2, peak_24h: 1 });
});

it('summarises response times from buckets', () => {
  expect([0, 199, 200, 999, 1000, 3000].map(perfBucket)).toEqual([0, 0, 1, 2, 3, 4]);
  const rows = new Map<string, PerfRow>();
  for (const [ms, ok] of [[100, true], [150, true], [2500, false]] as const) addPerfSample(rows, 'x', ms, ok);
  expect(rows.get('x')).toMatchObject({ calls: 3, errors: 1, total_ms: 2750, max_ms: 2500, b0: 2, b3: 1 });
  expect(perfPercentile([19, 0, 0, 1, 0], 0.95)).toBe(200);
  expect(perfPercentile([18, 0, 0, 2, 0], 0.95)).toBe(3000);
  expect(perfPercentile([0, 0, 0, 0, 0], 0.95)).toBeNull();
  expect(perfAverage(2750, 3)).toBe(917);
  expect(perfErrorRate(1, 3)).toBe(33.3);
});
