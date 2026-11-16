import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, expect, it } from 'vitest';
const db = new PGlite();
const owner='11111111-1111-4111-8111-111111111111', other='22222222-2222-4222-8222-222222222222', war='33333333-3333-4333-8333-333333333333';
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$; CREATE TABLE profiles(id uuid,banned boolean); CREATE TABLE clan_wars(id uuid PRIMARY KEY,from_clan_id uuid,requested_by uuid,status text,lobby_closed boolean,closed_at timestamptz); CREATE TABLE kw_lobby_messages(war_id uuid,body text); CREATE FUNCTION is_clan_leader(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$; INSERT INTO profiles VALUES('${owner}',false),('${other}',false);`);
  await db.exec(readFileSync('drizzle/migrations/0073_kw_lobby_permanent_deletion.sql','utf8'));
});
afterAll(() => db.close());
async function reset(status='open',closed=true) {
  await db.exec(`DELETE FROM kw_lobby_messages WHERE war_id='${war}'; DELETE FROM clan_wars WHERE id='${war}'; INSERT INTO clan_wars(id,requested_by,status,lobby_closed) VALUES('${war}','${owner}','open',false); INSERT INTO kw_lobby_messages VALUES('${war}','Salut'); UPDATE clan_wars SET status='${status}',lobby_closed=${closed} WHERE id='${war}'; SELECT set_config('test.uid','${owner}',false);`);
}
it('deletes messages permanently and cancels the request so it no longer blocks a new one', async () => {
  await reset(); await db.query('select kw_lobby_delete($1)',[war]);
  expect((await db.query('select body from kw_lobby_messages where war_id=$1',[war])).rows).toEqual([]);
  expect((await db.query('select status,lobby_deleted_at is not null as deleted from clan_wars where id=$1',[war])).rows).toEqual([{status:'cancelled',deleted:true}]);
  await db.query('select kw_lobby_delete($1)',[war]);
  await expect(db.query('select kw_lobby_set_closed($1,false)',[war])).rejects.toThrow('Forbidden');
});
it('requires closing the chat before deletion', async () => {
  await reset('open',false);
  await expect(db.query('select kw_lobby_delete($1)',[war])).rejects.toThrow('Not deletable');
});
it('rejects deletion by another player', async () => {
  await reset(); await db.exec(`SELECT set_config('test.uid','${other}',false)`);
  await expect(db.query('select kw_lobby_delete($1)',[war])).rejects.toThrow('Forbidden');
});
it('cannot cancel an accepted active match through chat deletion', async () => {
  await reset('active');
  await expect(db.query('select kw_lobby_delete($1)',[war])).rejects.toThrow('Not deletable');
});
it('rejects late messages into a closed chat', async () => {
  await reset();
  await expect(db.query('insert into kw_lobby_messages values($1,$2)',[war,'late'])).rejects.toThrow('Closed');
});