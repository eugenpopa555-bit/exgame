import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

let db: PGlite;
const user = '00000000-0000-4000-8000-000000000001';
async function tick(time: string) {
  await db.query('UPDATE clock_fixture SET at=$1', [time]);
  return (await db.query<{ count: number }>('SELECT enqueue_scheduled_gaming_alerts() AS count')).rows[0]?.count;
}
describe('Actual gaming reminder SQL', () => {
  beforeEach(async () => {
    db = new PGlite();
    await db.exec(`
      CREATE TABLE clock_fixture(at timestamptz); INSERT INTO clock_fixture VALUES('2026-11-13T07:00:00Z');
      CREATE FUNCTION fixture_now() RETURNS timestamptz LANGUAGE sql AS 'SELECT at FROM clock_fixture';
      CREATE TABLE profiles(id uuid PRIMARY KEY,banned boolean DEFAULT false);
      CREATE TABLE lucky_wheel_spins(user_id uuid,spun_at timestamptz);
      CREATE TABLE gaming_reminder_events(user_id uuid,event_key text,PRIMARY KEY(user_id,event_key));
      CREATE TABLE notifications(id uuid DEFAULT gen_random_uuid(),user_id uuid,type text,actor_name text,body_ro text,body_ru text);
      CREATE TABLE telegram_deliveries(notification_id uuid,public_image_url text,destination_path text);
      CREATE TABLE push_devices(user_id uuid,token text);
      CREATE TABLE push_deliveries(event_key text,token text,user_id uuid,kind text,body_ro text,body_ru text,public_image_url text,destination_path text,UNIQUE(event_key,token));
      CREATE TABLE schedule_fixture(open boolean DEFAULT true, unlimited boolean DEFAULT false); INSERT INTO schedule_fixture DEFAULT VALUES;
      CREATE FUNCTION game_is_open(text) RETURNS boolean LANGUAGE sql AS 'SELECT open FROM schedule_fixture';
      CREATE FUNCTION game_is_unlimited(text) RETURNS boolean LANGUAGE sql AS 'SELECT unlimited FROM schedule_fixture';
      INSERT INTO profiles(id) VALUES('${user}'); INSERT INTO push_devices VALUES('${user}','fixture-device');
    `);
    const migration = readFileSync('drizzle/migrations/0049_scheduled_gaming_reminders.sql', 'utf8');
    const start = migration.indexOf('CREATE FUNCTION public.enqueue_scheduled_gaming_alerts()');
    const end = migration.indexOf('REVOKE ALL ON FUNCTION', start);
    await db.exec(migration.slice(start, end).replaceAll('now()', 'fixture_now()'));
  });
  afterEach(async () => { await db.close(); });
  it('sends morning, daytime and evening once per account and slot', async () => {
    for (const time of ['07:00','12:00','19:00']) {
      expect(await tick(`2026-11-13T${time}:00Z`)).toBe(1);
      expect(await tick(`2026-11-13T${time}:30Z`)).toBe(0);
    }
    expect((await db.query('SELECT * FROM push_deliveries')).rows).toHaveLength(3);
  });
  it('does not announce wheel readiness before 24 hours', async () => {
    await db.exec(`INSERT INTO lucky_wheel_spins VALUES('${user}','2026-11-12T08:15:00Z')`);
    expect(await tick('2026-11-13T08:14:59Z')).toBe(0);
    expect(await tick('2026-11-13T08:15:00Z')).toBe(1);
    expect(await tick('2026-11-13T08:16:00Z')).toBe(0);
    expect((await db.query('SELECT destination_path FROM push_deliveries')).rows).toEqual([{ destination_path: '/gaming/roata-norocului' }]);
  });
  it('waits until the wheel opens and never sends night reminders', async () => {
    await db.exec(`INSERT INTO lucky_wheel_spins VALUES('${user}','2026-11-12T08:00:00Z'); UPDATE schedule_fixture SET open=false`);
    expect(await tick('2026-11-13T08:15:00Z')).toBe(0);
    await db.exec('UPDATE schedule_fixture SET open=true');
    expect(await tick('2026-11-13T21:00:00Z')).toBe(0);
    expect(await tick('2026-11-14T06:00:00Z')).toBe(1);
  });
  it('excludes banned players and unlimited-wheel cooldown reminders', async () => {
    await db.exec(`UPDATE profiles SET banned=true`);
    expect(await tick('2026-11-13T07:00:00Z')).toBe(0);
    await db.exec(`UPDATE profiles SET banned=false; INSERT INTO lucky_wheel_spins VALUES('${user}','2026-11-12T08:00:00Z'); UPDATE schedule_fixture SET unlimited=true`);
    expect(await tick('2026-11-13T08:15:00Z')).toBe(0);
  });
});