import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

const db = new PGlite();
const u = '11111111-1111-4111-8111-111111111111';
const row = (key: string, extra = '') => `INSERT INTO telegram_deliveries(user_id,chat_id,event_key,body_ro,body_ru${extra ? ',' + extra.split('=')[0] : ''}) VALUES('${u}',7,'${key}','ro','ru'${extra ? ',' + extra.split('=')[1] : ''});`;
const state = async (key: string) => (await db.query<{ status: string; attempts: number; started: boolean }>(`SELECT status,attempts,send_started_at IS NOT NULL started FROM telegram_deliveries WHERE event_key=$1`, [key])).rows[0];
const claim = async () => (await db.query<{ id: string; lease_id: string }>('SELECT id,lease_id FROM claim_telegram_alerts()')).rows;

beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE profiles(id uuid PRIMARY KEY,banned boolean DEFAULT false,lang text DEFAULT 'ro');
    CREATE TABLE telegram_links(user_id uuid PRIMARY KEY,chat_id bigint);
    CREATE TABLE notifications(id uuid PRIMARY KEY,user_id uuid); CREATE TABLE clan_wars(id uuid PRIMARY KEY,from_clan_id uuid,to_clan_id uuid);
    CREATE TABLE race_results(id uuid PRIMARY KEY,room_id uuid); CREATE TABLE race_room_members(room_id uuid,user_id uuid,status text);
    CREATE FUNCTION is_active_member(uuid,uuid) RETURNS boolean LANGUAGE sql AS 'SELECT false';
    CREATE FUNCTION can_enter_kw(uuid,uuid) RETURNS boolean LANGUAGE sql AS 'SELECT false';
    CREATE TABLE telegram_deliveries(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL,chat_id bigint NOT NULL,event_key text NOT NULL,notification_id uuid,war_id uuid,race_result_id uuid,
      body_ro text,body_ru text,status text NOT NULL DEFAULT 'pending',attempts integer NOT NULL DEFAULT 0,available_at timestamptz NOT NULL DEFAULT now(),lease_id uuid,created_at timestamptz NOT NULL DEFAULT now());
    INSERT INTO profiles(id) VALUES('${u}'); INSERT INTO telegram_links VALUES('${u}',7);`);
  await db.exec(readFileSync('drizzle/migrations/0118_telegram_no_stuck_no_duplicate_sends.sql', 'utf8'));
});
beforeEach(() => db.exec('DELETE FROM telegram_deliveries'));
afterAll(() => db.close());

it('closes deliveries that ran out of attempts instead of leaving them waiting forever', async () => {
  await db.exec(row('stuck') + `UPDATE telegram_deliveries SET status='sending',attempts=5,available_at=now()-interval '1 day';` + row('fresh'));
  const claimed = await claim();
  expect(claimed).toHaveLength(1);
  expect(await state('stuck')).toMatchObject({ status: 'failed', attempts: 5 });
  expect(await state('fresh')).toMatchObject({ status: 'sending', attempts: 1 });
});

it('never resends a delivery whose send had begun when the run was interrupted', async () => {
  await db.exec(row('interrupted') + `UPDATE telegram_deliveries SET status='sending',attempts=1,send_started_at=now()-interval '5 minutes',available_at=now()-interval '1 minute';`);
  expect(await claim()).toHaveLength(0);
  expect(await state('interrupted')).toMatchObject({ status: 'failed', attempts: 1 });
  expect(await claim()).toHaveLength(0);
});

it('still retries a claim that was interrupted before the send began', async () => {
  await db.exec(row('early') + `UPDATE telegram_deliveries SET status='sending',attempts=1,available_at=now()-interval '1 minute';`);
  expect(await claim()).toHaveLength(1);
  expect(await state('early')).toMatchObject({ status: 'sending', attempts: 2 });
});

it('returns unstarted items to the queue without using an attempt, but not one already being sent', async () => {
  await db.exec(row('a') + row('b'));
  const claimed = await claim();
  expect(claimed).toHaveLength(2);
  await db.exec(`UPDATE telegram_deliveries SET send_started_at=now() WHERE event_key='a'`);
  const released = await db.query<{ n: number }>('SELECT release_telegram_alerts($1::uuid[]) n', [claimed.map((c) => c.lease_id)]);
  expect(released.rows[0]?.n).toBe(1);
  expect(await state('a')).toMatchObject({ status: 'sending', attempts: 1, started: true });
  expect(await state('b')).toMatchObject({ status: 'pending', attempts: 0 });
});

it('players cannot release or claim the queue', async () => {
  await db.exec('SET ROLE authenticated');
  await expect(db.query(`SELECT release_telegram_alerts('{}'::uuid[])`)).rejects.toThrow(/permission denied/);
  await db.exec('RESET ROLE');
});
