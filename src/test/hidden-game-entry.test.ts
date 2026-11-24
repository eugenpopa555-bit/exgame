import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

const db = new PGlite();
beforeAll(async () => {
  await db.exec(`
    CREATE TABLE game_schedules(game text PRIMARY KEY, visible boolean, enabled boolean, always_open boolean, days smallint[], open_from time, open_until time);
    INSERT INTO game_schedules SELECT g,true,true,true,ARRAY[1,2,3,4,5,6,7]::smallint[],'00:00'::time,'23:59'::time FROM unnest(ARRAY['lucky-wheel','diamond-racing','piano-tiles','last-zone','russian-draughts']) g;
    CREATE TABLE game_plays(user_id uuid, game_id text);
    CREATE TABLE settled_results(state text, diamonds int);
    INSERT INTO settled_results VALUES('paid',500),('sent',1000),('refunded',1500),('closed',2000);
    CREATE FUNCTION create_race_room() RETURNS uuid LANGUAGE plpgsql AS $fn$
BEGIN
      RETURN '11111111-1111-4111-8111-111111111111'::uuid;
    END $fn$;
    CREATE FUNCTION invite_race_player(uuid,uuid,text) RETURNS text LANGUAGE plpgsql AS $fn$
BEGIN
      RETURN 'ok';
    END $fn$;
    CREATE FUNCTION respond_race_invite(_room uuid,_accept boolean) RETURNS text LANGUAGE plpgsql AS $fn$
BEGIN
      RETURN 'ok';
    END $fn$;
    CREATE FUNCTION start_race_room(uuid) RETURNS text LANGUAGE plpgsql AS $fn$
BEGIN
      RETURN 'ok';
    END $fn$;
    CREATE FUNCTION record_game_play(_game text) RETURNS boolean LANGUAGE plpgsql AS $fn$
BEGIN
 INSERT INTO public.game_plays(user_id,game_id) VALUES('11111111-1111-4111-8111-111111111111',_game);
      RETURN true;
    END $fn$;
    CREATE FUNCTION draughts_action(_action text,_room uuid,_target uuid,_body text) RETURNS uuid LANGUAGE plpgsql AS $fn$
BEGIN
      RETURN '11111111-1111-4111-8111-111111111111'::uuid;
    END $fn$;
    CREATE FUNCTION draughts_commit(_room uuid,_caller uuid,_version integer,_state jsonb,_start boolean) RETURNS boolean LANGUAGE plpgsql AS $fn$
BEGIN
 IF _start THEN
      RETURN true;
 END IF;
      RETURN true;
    END $fn$;
    CREATE FUNCTION enqueue_scheduled_gaming_alerts() RETURNS integer LANGUAGE plpgsql AS $fn$
DECLARE h integer:=9; total integer;
BEGIN
      SELECT count(*) INTO total FROM game_schedules WHERE enabled AND h IN (9,14,21);
      RETURN total;
    END $fn$;
  `);
  await db.exec(readFileSync('drizzle/migrations/0102_enforce_hidden_game_entry.sql', 'utf8'));
  await db.exec(readFileSync('drizzle/migrations/0103_hidden_draughts_start_guard.sql', 'utf8'));
});
afterAll(() => db.close());
beforeEach(() => db.exec('UPDATE game_schedules SET visible=true; DELETE FROM game_plays;'));

it.each(['lucky-wheel','diamond-racing','piano-tiles','last-zone','russian-draughts'])('hidden %s is not open and cannot broadcast participation', async game => {
  await db.query('UPDATE game_schedules SET visible=false WHERE game=$1', [game]);
  expect((await db.query('SELECT game_is_open($1) AS open', [game])).rows).toEqual([{ open: false }]);
  expect((await db.query('SELECT record_game_play($1) AS recorded', [game])).rows).toEqual([{ recorded: false }]);
  expect((await db.query('SELECT * FROM game_plays')).rows).toEqual([]);
  await db.query('UPDATE game_schedules SET visible=true WHERE game=$1', [game]);
  expect((await db.query('SELECT game_is_open($1) AS open', [game])).rows).toEqual([{ open: true }]);
});

it('hidden racing blocks new rooms, invitations, acceptance and starts but permits declining', async () => {
  await db.exec("UPDATE game_schedules SET visible=false WHERE game='diamond-racing'");
  await expect(db.query('SELECT create_race_room()')).rejects.toThrow('Game hidden');
  expect((await db.query("SELECT invite_race_player(NULL,NULL,'spectator') AS result")).rows).toEqual([{ result: 'invalid' }]);
  expect((await db.query('SELECT respond_race_invite(NULL,true) AS result')).rows).toEqual([{ result: 'invalid' }]);
  expect((await db.query('SELECT respond_race_invite(NULL,false) AS result')).rows).toEqual([{ result: 'ok' }]);
  expect((await db.query('SELECT start_race_room(NULL) AS result')).rows).toEqual([{ result: 'invalid' }]);
});

it.each(['match','invite','accept','ready'])('hidden draughts blocks %s without blocking room cleanup', async action => {
  await db.exec("UPDATE game_schedules SET visible=false WHERE game='russian-draughts'");
  await expect(db.query('SELECT draughts_action($1,NULL,NULL,NULL)', [action])).rejects.toThrow('Game hidden');
  expect((await db.query("SELECT draughts_action('leave',NULL,NULL,NULL) AS result")).rows).toEqual([{ result: '11111111-1111-4111-8111-111111111111' }]);
});

it('no visible games means no general gaming reminders; showing one restores reminders', async () => {
  await db.exec('UPDATE game_schedules SET visible=false');
  expect((await db.query('SELECT enqueue_scheduled_gaming_alerts() AS total')).rows).toEqual([{ total: 0 }]);
  await db.exec("UPDATE game_schedules SET visible=true WHERE game='last-zone'");
  expect((await db.query('SELECT enqueue_scheduled_gaming_alerts() AS total')).rows).toEqual([{ total: 5 }]);
});

it('hidden draughts cannot start through the versioned commit path', async () => {
  await db.exec("UPDATE game_schedules SET visible=false WHERE game='russian-draughts'");
  expect((await db.query("SELECT draughts_commit(NULL,NULL,0,'{}',true) AS started")).rows).toEqual([{ started: false }]);
  await db.exec("UPDATE game_schedules SET visible=true WHERE game='russian-draughts'");
  expect((await db.query("SELECT draughts_commit(NULL,NULL,0,'{}',true) AS started")).rows).toEqual([{ started: true }]);
});

it('hiding never rewrites settled results or unrelated schedule fields', async () => {
  await db.exec('UPDATE game_schedules SET visible=false');
  expect((await db.query('SELECT * FROM settled_results ORDER BY diamonds')).rows).toEqual([
    { state:'paid',diamonds:500 },{ state:'sent',diamonds:1000 },{ state:'refunded',diamonds:1500 },{ state:'closed',diamonds:2000 },
  ]);
  expect((await db.query('SELECT count(*)::int AS total FROM game_schedules WHERE enabled AND always_open')).rows).toEqual([{ total:5 }]);
});