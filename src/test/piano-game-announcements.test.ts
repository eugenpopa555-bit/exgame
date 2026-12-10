import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

const db = new PGlite();
const player = '11111111-1111-4111-8111-111111111111';
const friend = '22222222-2222-4222-8222-222222222222';
const stranger = '33333333-3333-4333-8333-333333333333';
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
    CREATE TABLE profiles(id uuid PRIMARY KEY,ff_nickname text,banned boolean DEFAULT false);
    CREATE TABLE game_schedules(game text PRIMARY KEY,reward_mode text,visible boolean DEFAULT true);
    INSERT INTO game_schedules VALUES('piano-tiles','real'),('lucky-wheel','real');
    CREATE FUNCTION game_has_real_prizes(text) RETURNS boolean LANGUAGE sql AS $$ SELECT reward_mode='real' FROM game_schedules WHERE game=$1 $$;
    CREATE TABLE game_plays(user_id uuid,game_id text,last_broadcast_at timestamptz,UNIQUE(user_id,game_id));
    CREATE TABLE friendships(requester_id uuid,addressee_id uuid,status text);
    CREATE TABLE social_blocks(user_id uuid,blocked_id uuid);
    CREATE TABLE notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,type text,actor_id uuid,actor_name text,body_ro text,body_ru text,image_path text);
    CREATE TABLE push_devices(user_id uuid,token text);
    CREATE TABLE push_deliveries(event_key text,token text,user_id uuid,kind text,body_ro text,body_ru text,image_path text,destination_path text);
    CREATE TABLE telegram_deliveries(notification_id uuid,image_path text,destination_path text);
    CREATE FUNCTION mirror_notification() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN INSERT INTO telegram_deliveries(notification_id) VALUES(NEW.id); RETURN NEW; END $$;
    CREATE TRIGGER mirror AFTER INSERT ON notifications FOR EACH ROW EXECUTE FUNCTION mirror_notification();
    INSERT INTO profiles VALUES('${player}','Pianist',false),('${friend}','Friend',false),('${stranger}','Stranger',false);
    INSERT INTO push_devices VALUES('${friend}','friend-phone'),('${stranger}','stranger-phone');`);
  await db.exec(readFileSync('drizzle/migrations/0134_friend_only_gaming_alerts.sql', 'utf8'));
});
afterAll(() => db.close());
beforeEach(async () => {
  await db.exec(`TRUNCATE game_plays,notifications,push_deliveries,telegram_deliveries,friendships,social_blocks;
    INSERT INTO friendships VALUES('${friend}','${player}','accepted');
    UPDATE game_schedules SET reward_mode='real'; UPDATE profiles SET banned=false;
    SELECT set_config('test.uid','${player}',false);`);
});
it('tells only accepted friends that their friend entered Gaming', async () => {
  expect((await db.query('SELECT record_game_play(\'piano-tiles\') sent')).rows).toEqual([{sent:true}]);
  expect((await db.query('SELECT user_id,game_id FROM game_plays')).rows).toEqual([{user_id:player,game_id:'piano-tiles'}]);
  expect((await db.query('SELECT user_id,body_ro,body_ru FROM notifications')).rows).toEqual([
    { user_id: friend, body_ro: '🎮 Prietenul tău Pianist a intrat în Gaming.', body_ru: '🎮 Твой друг Pianist зашёл в Gaming.' },
  ]);
  expect((await db.query('SELECT token,destination_path FROM push_deliveries')).rows).toEqual([{token:'friend-phone',destination_path:'/gaming'}]);
  expect((await db.query('SELECT destination_path FROM telegram_deliveries')).rows).toEqual([{destination_path:'/gaming'}]);
});
it('sends one alert per player per 24 hours however many games are opened', async () => {
  await db.exec(`SELECT record_game_play('piano-tiles'); SELECT record_game_play('piano-tiles'); SELECT record_game_play('lucky-wheel');`);
  expect((await db.query('SELECT * FROM game_plays')).rows).toHaveLength(2);
  expect((await db.query('SELECT * FROM notifications')).rows).toHaveLength(1);
  await db.exec(`UPDATE game_plays SET last_broadcast_at=now()-interval '25 hours' WHERE last_broadcast_at IS NOT NULL; SELECT record_game_play('lucky-wheel');`);
  expect((await db.query('SELECT * FROM notifications')).rows).toHaveLength(2);
});
it('skips pending friendships and players who blocked each other', async () => {
  await db.exec(`UPDATE friendships SET status='pending'; SELECT record_game_play('piano-tiles');`);
  expect((await db.query('SELECT * FROM notifications')).rows).toHaveLength(0);
  await db.exec(`TRUNCATE game_plays; UPDATE friendships SET status='accepted'; INSERT INTO social_blocks VALUES('${friend}','${player}'); SELECT record_game_play('piano-tiles');`);
  expect((await db.query('SELECT * FROM notifications')).rows).toHaveLength(0);
  expect((await db.query('SELECT * FROM push_deliveries')).rows).toHaveLength(0);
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
