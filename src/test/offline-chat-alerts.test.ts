import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, it, expect } from 'vitest';
const db = new PGlite();
const a='11111111-1111-4111-8111-111111111111', b='22222222-2222-4222-8222-222222222222', c='33333333-3333-4333-8333-333333333333';
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE profiles(id uuid PRIMARY KEY,ff_nickname text,banned boolean DEFAULT false);
    CREATE TABLE app_online_sessions(user_id uuid,session_id uuid,seen_at timestamptz);
    CREATE TABLE notifications(id uuid DEFAULT gen_random_uuid());
    CREATE TABLE direct_messages(id uuid DEFAULT gen_random_uuid(),sender_id uuid,recipient_id uuid,body text,deleted boolean DEFAULT false,read_at timestamptz);
    CREATE TABLE messages(id uuid DEFAULT gen_random_uuid(),user_id uuid,clan_id uuid,deleted boolean DEFAULT false);
    CREATE TABLE kw_messages(id uuid DEFAULT gen_random_uuid(),user_id uuid,war_id uuid);
    CREATE TABLE clan_wars(id uuid,status text,from_clan_id uuid,to_clan_id uuid,requested_by uuid,lobby_closed boolean DEFAULT false);
    CREATE TABLE kw_lobby_messages(id uuid DEFAULT gen_random_uuid(),user_id uuid,war_id uuid);
    CREATE TABLE push_devices(token text,user_id uuid);
    CREATE TABLE telegram_links(user_id uuid,chat_id bigint);
    CREATE TABLE push_deliveries(id uuid DEFAULT gen_random_uuid(),event_key text,token text,user_id uuid,kind text,body_ro text,body_ru text,destination_path text,status text DEFAULT 'pending',UNIQUE(event_key,token));
    CREATE TABLE telegram_deliveries(id uuid DEFAULT gen_random_uuid(),user_id uuid,chat_id bigint,event_key text,body_ro text,body_ru text,destination_path text,status text DEFAULT 'pending',UNIQUE(user_id,event_key));
    CREATE FUNCTION dm_allowed(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT $1<>$2 $$;
    CREATE FUNCTION is_active_member(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT $2 IN ('${a}'::uuid,'${b}'::uuid) $$;
    CREATE FUNCTION is_clan_leader(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT $2='${a}'::uuid $$;
    CREATE FUNCTION noop() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
    CREATE TRIGGER messages_phone_push AFTER INSERT ON messages FOR EACH ROW EXECUTE FUNCTION noop();
    CREATE TRIGGER kw_messages_phone_push AFTER INSERT ON kw_messages FOR EACH ROW EXECUTE FUNCTION noop();
    INSERT INTO profiles(id,ff_nickname) VALUES('${a}','A'),('${b}','B'),('${c}','C');
    INSERT INTO push_devices VALUES('token-b','${b}'),('token-c','${c}'); INSERT INTO telegram_links VALUES('${b}',2),('${c}',3);`);
  await db.exec(readFileSync('drizzle/migrations/0059_offline_chat_alerts.sql','utf8'));
  await db.exec(readFileSync('drizzle/migrations/0060_chat_alert_trigger_record_safety.sql','utf8'));
});
afterAll(() => db.close());
it('absent private recipient gets Telegram and Firebase but no inbox entry', async () => {
  await db.exec(`INSERT INTO direct_messages(sender_id,recipient_id,body) VALUES('${a}','${b}','hello');`);
  expect((await db.query('SELECT user_id,status FROM push_deliveries')).rows).toEqual([{user_id:b,status:'pending'}]);
  expect((await db.query('SELECT user_id,status FROM telegram_deliveries')).rows).toEqual([{user_id:b,status:'pending'}]);
  expect((await db.query('SELECT count(*)::int n FROM notifications')).rows).toEqual([{n:0}]);
});
it('a visible app session suppresses alerts, including a second tab', async () => {
  await db.exec(`INSERT INTO app_online_sessions VALUES('${b}',gen_random_uuid(),now()); INSERT INTO direct_messages(sender_id,recipient_id,body) VALUES('${a}','${b}','online');`);
  expect((await db.query('SELECT count(*)::int n FROM push_deliveries')).rows).toEqual([{n:1}]);
  await db.exec(`UPDATE push_deliveries SET status='sending'; UPDATE telegram_deliveries SET status='sending';`);
  expect((await db.query('SELECT status FROM push_deliveries')).rows).toEqual([{status:'skipped'}]);
  expect((await db.query('SELECT status FROM telegram_deliveries')).rows).toEqual([{status:'skipped'}]);
});
it('expired presence resumes alerts and read messages cannot be delivered', async () => {
  await db.exec(`UPDATE app_online_sessions SET seen_at=now()-interval '91 seconds'; INSERT INTO direct_messages(sender_id,recipient_id,body) VALUES('${a}','${b}','absent');`);
  expect((await db.query("SELECT count(*)::int n FROM push_deliveries WHERE status='pending'")).rows).toEqual([{n:1}]);
  await db.exec('UPDATE direct_messages SET read_at=now(); UPDATE push_deliveries SET status=\'sending\';');
  expect((await db.query("SELECT count(*)::int n FROM push_deliveries WHERE status='sending'")).rows).toEqual([{n:0}]);
});
it('clan alerts exclude outsiders and never add inbox rows', async () => {
  await db.exec(`INSERT INTO messages(user_id,clan_id) VALUES('${a}','${a}');`);
  expect((await db.query("SELECT user_id FROM push_deliveries WHERE chat_source='clan'")).rows).toEqual([{user_id:b}]);
  expect((await db.query('SELECT count(*)::int n FROM notifications')).rows).toEqual([{n:0}]);
});
it('anonymous and ordinary callers cannot access the service-only delivery guard', async () => {
  expect((await db.query("SELECT has_function_privilege('anon','chat_alert_allowed(text,uuid,uuid)','execute') a,has_function_privilege('authenticated','chat_alert_allowed(text,uuid,uuid)','execute') u")).rows).toEqual([{a:false,u:false}]);
});
it('KW lobby alerts target its creator and previous speakers, not every player', async () => {
  await db.exec(`INSERT INTO clan_wars(id,status,from_clan_id,requested_by) VALUES('${c}','open','${a}','${a}'); INSERT INTO kw_lobby_messages(user_id,war_id) VALUES('${b}','${c}'); INSERT INTO kw_lobby_messages(user_id,war_id) VALUES('${a}','${c}');`);
  expect((await db.query("SELECT user_id FROM push_deliveries WHERE chat_source='lobby'")).rows).toEqual([{user_id:b}]);
  expect((await db.query("SELECT count(*)::int n FROM telegram_deliveries WHERE chat_source='lobby' AND user_id=$1",[c])).rows).toEqual([{n:0}]);
});
it('active KW messages notify authorized clan participants only', async () => {
  await db.exec(`INSERT INTO clan_wars(id,status,from_clan_id,to_clan_id) VALUES('${b}','active','${a}','${b}'); INSERT INTO kw_messages(user_id,war_id) VALUES('${a}','${b}');`);
  expect((await db.query("SELECT user_id FROM push_deliveries WHERE chat_source='kw'")).rows).toEqual([{user_id:b}]);
});