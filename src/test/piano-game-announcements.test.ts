import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

const db = new PGlite();
const player = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
    CREATE TABLE profiles(id uuid PRIMARY KEY,ff_nickname text,banned boolean DEFAULT false);
    CREATE TABLE game_schedules(game text PRIMARY KEY,reward_mode text);
    INSERT INTO game_schedules VALUES('piano-tiles','real');
    CREATE FUNCTION game_has_real_prizes(text) RETURNS boolean LANGUAGE sql AS $$ SELECT reward_mode='real' FROM game_schedules WHERE game=$1 $$;
    CREATE TABLE game_plays(user_id uuid,game_id text,last_broadcast_at timestamptz,UNIQUE(user_id,game_id));
    CREATE TABLE notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,type text,actor_id uuid,actor_name text,body_ro text,body_ru text,image_path text);
    CREATE TABLE push_devices(user_id uuid,token text);
    CREATE TABLE push_deliveries(event_key text,token text,user_id uuid,kind text,body_ro text,body_ru text,image_path text,destination_path text);
    CREATE TABLE telegram_deliveries(notification_id uuid,image_path text,destination_path text);
    CREATE FUNCTION mirror_notification() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN INSERT INTO telegram_deliveries(notification_id) VALUES(NEW.id); RETURN NEW; END $$;
    CREATE TRIGGER mirror AFTER INSERT ON notifications FOR EACH ROW EXECUTE FUNCTION mirror_notification();
    INSERT INTO profiles VALUES('${player}','Pianist',false),('${other}','Recipient',false);
    INSERT INTO push_devices VALUES('${other}','fixture');`);
  await db.exec(readFileSync('drizzle/migrations/0091_piano_game_play_announcements.sql', 'utf8'));
});
afterAll(() => db.close());
beforeEach(async () => {
  await db.exec(`TRUNCATE game_plays,notifications,push_deliveries,telegram_deliveries;
    UPDATE game_schedules SET reward_mode='real'; UPDATE profiles SET banned=false;
    SELECT set_config('test.uid','${player}',false);`);
});
it('counts a distinct piano player and queues the piano image, total, and exact destination for Telegram', async () => {
  expect((await db.query('SELECT record_game_play(\'piano-tiles\') sent')).rows).toEqual([{sent:true}]);
  expect((await db.query('SELECT user_id,game_id FROM game_plays')).rows).toEqual([{user_id:player,game_id:'piano-tiles'}]);
  expect((await db.query('SELECT image_path,destination_path FROM telegram_deliveries')).rows).toEqual([{image_path:'games/piano-tiles.png',destination_path:'/gaming/piano-tiles'}]);
  const notice = (await db.query<{body_ro:string;body_ru:string;user_id:string}>('SELECT body_ro,body_ru,user_id FROM notifications')).rows[0];
  expect(notice?.user_id).toBe(other);
  expect(notice?.body_ro).toContain('1 jucători');
  expect(notice?.body_ru).toContain('1 игроков');
  expect((await db.query('SELECT destination_path FROM push_deliveries')).rows).toEqual([{destination_path:'/gaming/piano-tiles'}]);
});
it('does not send duplicate piano alerts during 24 hours or count replay as another person', async () => {
  await db.exec(`SELECT record_game_play('piano-tiles'); SELECT record_game_play('piano-tiles');`);
  expect((await db.query('SELECT * FROM game_plays')).rows).toHaveLength(1);
  expect((await db.query('SELECT * FROM telegram_deliveries')).rows).toHaveLength(1);
  await db.exec(`UPDATE game_plays SET last_broadcast_at=now()-interval '25 hours'; SELECT record_game_play('piano-tiles');`);
  expect((await db.query('SELECT * FROM telegram_deliveries')).rows).toHaveLength(2);
});
it('counts practice participation but sends no inbox, phone or Telegram announcements', async () => {
  await db.exec(`UPDATE game_schedules SET reward_mode='test'; SELECT record_game_play('piano-tiles');`);
  expect((await db.query('SELECT * FROM game_plays')).rows).toHaveLength(1);
  for (const table of ['notifications','push_deliveries','telegram_deliveries']) {
    expect((await db.query(`SELECT * FROM ${table}`)).rows).toHaveLength(0);
  }
});
it('rejects signed-out callers and records no banned player', async () => {
  await db.exec(`SELECT set_config('test.uid','',false);`);
  await expect(db.query(`SELECT record_game_play('piano-tiles')`)).rejects.toThrow('Unauthorized');
  await db.exec(`SELECT set_config('test.uid','${player}',false); UPDATE profiles SET banned=true WHERE id='${player}'; SELECT record_game_play('piano-tiles');`);
  expect((await db.query('SELECT * FROM game_plays')).rows).toHaveLength(0);
});