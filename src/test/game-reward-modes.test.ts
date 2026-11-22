import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, beforeEach, expect, it } from 'vitest';

const db = new PGlite();
const user = '11111111-1111-4111-8111-111111111111';
const sql = (name: string) => readFileSync(`drizzle/migrations/${name}.sql`, 'utf8');
beforeAll(async () => {
  await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${user}'::uuid $$;
    CREATE FUNCTION has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('test.admin',true)='true' $$;
    CREATE TABLE profiles(id uuid PRIMARY KEY, ff_uid text, ff_nickname text, ff_region text, banned boolean DEFAULT false);
    INSERT INTO profiles VALUES('${user}','12345678','Test','CIS',false);
    CREATE TABLE racing_attempts(user_id uuid PRIMARY KEY,last_started_at timestamptz);
    CREATE TABLE lucky_wheel_spins(user_id uuid PRIMARY KEY,spun_at timestamptz,segment integer,diamonds integer);
    CREATE TABLE telegram_links(user_id uuid,chat_id bigint);
    INSERT INTO telegram_links VALUES('${user}',123);
    CREATE TABLE telegram_deliveries(user_id uuid,chat_id bigint,event_key text,body_ro text,body_ru text,image_path text,destination_path text, UNIQUE(user_id,event_key));
    CREATE TABLE game_reward_controls(id boolean,wheel_enabled boolean);
    CREATE TABLE game_reward_orders(user_id uuid,game text,source_id text UNIQUE,ff_uid text,ff_region text,diamonds integer);
    CREATE TABLE game_plays(user_id uuid,game_id text,last_broadcast_at timestamptz, UNIQUE(user_id,game_id));
    CREATE FUNCTION activity_today() RETURNS date LANGUAGE sql AS $$ SELECT current_date $$;`);
  await db.exec(sql('0034_admin_game_schedules'));
  await db.exec(sql('0078_manual_game_prizes'));
  await db.exec(sql('0079_manual_wheel_prize_status'));
  await db.exec(sql('0083_wheel_prize_slot_disambiguation'));
  // Only these legacy functions' early exits are needed here; real fan-out is tested through record_game_prize.
  const legacy = sql('0043_owner_funded_game_reward_controls');
  await db.exec(legacy.slice(legacy.indexOf('CREATE FUNCTION public.enqueue_wheel_reward()')));
  await db.exec(`CREATE FUNCTION record_game_play(_game text) RETURNS boolean LANGUAGE plpgsql AS $$ BEGIN
      INSERT INTO public.game_plays(user_id,game_id) VALUES(auth.uid(),_game) ON CONFLICT DO NOTHING;
      UPDATE public.game_plays SET last_broadcast_at=now();
      INSERT INTO telegram_deliveries(user_id,chat_id,event_key) VALUES(auth.uid(),123,'play'); RETURN true; END $$;
    CREATE FUNCTION enqueue_telegram_race_result() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      INSERT INTO public.telegram_deliveries(user_id,chat_id,event_key) VALUES(auth.uid(),123,'versus'); RETURN NEW; END $$;`);
  await db.exec(sql('0087_admin_game_reward_modes'));
  await db.exec(sql('0088_race_prize_mode_status'));
  await db.exec(sql('0089_serialize_game_reward_mode_switches'));
  await db.exec(`CREATE TABLE test_versus_result(id integer);
    CREATE TRIGGER test_versus AFTER INSERT ON test_versus_result FOR EACH ROW EXECUTE FUNCTION enqueue_telegram_race_result();`);
});
afterAll(() => db.close());
beforeEach(async () => {
  await db.exec(`RESET ROLE; SELECT set_config('test.admin','false',false);
    TRUNCATE game_prizes,lucky_wheel_spins,racing_attempts,telegram_deliveries,game_plays,wheel_prize_slots,game_reward_orders,game_reward_controls,test_versus_result;
    UPDATE game_schedules SET reward_mode='real',mode='unlimited';
    INSERT INTO wheel_prize_slots VALUES(current_date,1,110,NULL,NULL);`);
});
it('unlimited test wheel never consumes real slots or creates winnings or Telegram alerts', async () => {
  await db.exec(`UPDATE game_schedules SET reward_mode='test' WHERE game='lucky-wheel';`);
  for (let i = 0; i < 5; i++) {
    expect((await db.query<{r: {spun: boolean; prizesAvailable: boolean}}>('SELECT spin_reward_wheel() r')).rows[0]?.r).toMatchObject({spun:true,prizesAvailable:false});
  }
  expect((await db.query('SELECT winner_id FROM wheel_prize_slots')).rows).toEqual([{winner_id:null}]);
  expect((await db.query('SELECT * FROM game_prizes')).rows).toHaveLength(0);
  expect((await db.query('SELECT * FROM telegram_deliveries')).rows).toHaveLength(0);
});
it('test mode blocks direct prize recording and real mode still creates exactly 110 diamonds and one Telegram entry', async () => {
  await db.exec(`UPDATE game_schedules SET reward_mode='test' WHERE game='lucky-wheel';`);
  expect((await db.query<{r:string|null}>(`SELECT record_game_prize('${user}','lucky-wheel','test',110) r`)).rows[0]?.r).toBeNull();
  expect((await db.query('SELECT * FROM telegram_deliveries')).rows).toHaveLength(0);
  await db.exec(`UPDATE game_schedules SET reward_mode='real' WHERE game='lucky-wheel'; SELECT record_game_prize('${user}','lucky-wheel','real',110);`);
  expect((await db.query('SELECT diamonds FROM game_prizes')).rows).toEqual([{diamonds:110}]);
  expect((await db.query('SELECT * FROM telegram_deliveries')).rows).toHaveLength(1);
});
it('a test racing attempt cannot become a real prize after switching back to real mode', async () => {
  await db.exec(`UPDATE game_schedules SET reward_mode='test' WHERE game='diamond-racing'; SELECT start_racing_attempt();
    UPDATE racing_attempts SET last_started_at=now()-interval '60 seconds';
    UPDATE game_schedules SET reward_mode='real' WHERE game='diamond-racing';`);
  expect((await db.query<{r:{recorded:boolean;test:boolean}}>('SELECT report_racing_prize(160) r')).rows[0]?.r).toEqual({recorded:false,test:true});
  expect((await db.query('SELECT * FROM game_prizes')).rows).toHaveLength(0);
  expect((await db.query('SELECT * FROM telegram_deliveries')).rows).toHaveLength(0);
});
it('switching a real race to test blocks its prize immediately', async () => {
  await db.exec(`SELECT start_racing_attempt(); UPDATE racing_attempts SET last_started_at=now()-interval '60 seconds';
    UPDATE game_schedules SET reward_mode='test' WHERE game='diamond-racing';`);
  expect((await db.query<{r:{recorded:boolean}}>('SELECT report_racing_prize(100) r')).rows[0]?.r.recorded).toBe(false);
  expect((await db.query('SELECT * FROM telegram_deliveries')).rows).toHaveLength(0);
});
it('a new real race refreshes its snapshot and can record the 160-diamond result', async () => {
  await db.exec(`UPDATE game_schedules SET reward_mode='test' WHERE game='diamond-racing'; SELECT start_racing_attempt();
    UPDATE game_schedules SET reward_mode='real' WHERE game='diamond-racing'; SELECT start_racing_attempt();
    UPDATE racing_attempts SET last_started_at=now()-interval '60 seconds';`);
  expect((await db.query<{r:{recorded:boolean}}>('SELECT report_racing_prize(160) r')).rows[0]?.r.recorded).toBe(true);
  expect((await db.query('SELECT diamonds FROM game_prizes')).rows).toEqual([{diamonds:160}]);
});
it('practice keeps player counts without sending play Telegram announcements', async () => {
  await db.exec(`UPDATE game_schedules SET reward_mode='test' WHERE game='diamond-racing'; SELECT record_game_play('diamond-racing');`);
  expect((await db.query('SELECT game_id FROM game_plays')).rows).toEqual([{game_id:'diamond-racing'}]);
  expect((await db.query('SELECT * FROM telegram_deliveries')).rows).toHaveLength(0);
});
it('test mode blocks supplier orders even if the old delivery switch is enabled', async () => {
  await db.exec(`INSERT INTO game_reward_controls VALUES(true,true);
    UPDATE game_schedules SET reward_mode='test' WHERE game='lucky-wheel';
    INSERT INTO lucky_wheel_spins VALUES('${user}',now(),0,100);`);
  expect((await db.query('SELECT * FROM game_reward_orders')).rows).toHaveLength(0);
  await db.exec(`UPDATE game_schedules SET reward_mode='real' WHERE game='lucky-wheel';
    UPDATE lucky_wheel_spins SET spun_at=now()+interval '1 second' WHERE user_id='${user}';`);
  expect((await db.query('SELECT diamonds FROM game_reward_orders')).rows).toEqual([{diamonds:110}]);
});
it('test racing suppresses the versus Telegram result path too', async () => {
  await db.exec(`UPDATE game_schedules SET reward_mode='test' WHERE game='diamond-racing'; INSERT INTO test_versus_result VALUES(1);`);
  expect((await db.query('SELECT * FROM telegram_deliveries')).rows).toHaveLength(0);
});
it('only the superadmin can change prize mode and unlimited remains independent', async () => {
  await db.exec(`SET ROLE authenticated; UPDATE game_schedules SET reward_mode='test' WHERE game='lucky-wheel'; RESET ROLE;`);
  expect((await db.query('SELECT reward_mode FROM game_schedules WHERE game=\'lucky-wheel\'')).rows).toEqual([{reward_mode:'real'}]);
  await db.exec(`SELECT set_config('test.admin','true',false); SET ROLE authenticated;
    UPDATE game_schedules SET reward_mode='test' WHERE game='lucky-wheel'; RESET ROLE;`);
  expect((await db.query('SELECT reward_mode,mode FROM game_schedules WHERE game=\'lucky-wheel\'')).rows).toEqual([{reward_mode:'test',mode:'unlimited'}]);
  expect((await db.query('SELECT reward_mode FROM game_schedules WHERE game=\'diamond-racing\'')).rows).toEqual([{reward_mode:'real'}]);
});