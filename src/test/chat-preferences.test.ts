import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, it, expect } from 'vitest';
const db = new PGlite();
const a='11111111-1111-4111-8111-111111111111', b='22222222-2222-4222-8222-222222222222', c='33333333-3333-4333-8333-333333333333', d='44444444-4444-4444-8444-444444444444', e='55555555-5555-4555-8555-555555555555';
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$; CREATE TABLE profiles(id uuid PRIMARY KEY,banned boolean DEFAULT false); CREATE TABLE direct_messages(id uuid,sender_id uuid,recipient_id uuid); CREATE TABLE messages(id uuid,user_id uuid,clan_id uuid); CREATE TABLE notifications(user_id uuid,type text,body_ro text,body_ru text); CREATE FUNCTION has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT $1='${e}'::uuid $$; CREATE FUNCTION is_active_member(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT $2='${a}'::uuid $$; CREATE FUNCTION dm_inbox() RETURNS TABLE(peer_id uuid) LANGUAGE sql AS $$ SELECT id FROM profiles WHERE id<>auth.uid() $$; INSERT INTO profiles(id) VALUES('${a}'),('${b}'),('${c}'),('${d}'),('${e}'); SELECT set_config('test.uid','${a}',false);`);
  await db.exec(readFileSync('drizzle/migrations/0058_chat_preferences_and_reports.sql','utf8'));
});
afterAll(() => db.close());
it('allows exactly 3 favorites and rejects a fourth', async () => {
  for(const id of [b,c,d]) await db.query('select chat_preference($1,$2)',[id,'favorite']);
  await expect(db.query('select chat_preference($1,$2)',[e,'favorite'])).rejects.toThrow('Maximum 3');
  expect((await db.query('select count(*)::int n from chat_preferences where favorite')).rows).toEqual([{n:3}]);
});
it('archives and restores only the caller conversation', async () => {
  await db.query('select chat_preference($1,$2)',[b,'archive']);
  expect((await db.query('select archived,favorite from chat_preferences where peer_id=$1',[b])).rows).toEqual([{archived:true,favorite:false}]);
  await db.query('select chat_preference($1,$2)',[b,'restore']);
  expect((await db.query('select archived,hidden from chat_preferences where peer_id=$1',[b])).rows).toEqual([{archived:false,hidden:false}]);
});
it('requires a report reason and refuses inaccessible message reports', async () => {
  await expect(db.query('select chat_report($1,$2,$3)',[b,'conversation',''])).rejects.toThrow('Reason required');
  await expect(db.query('select chat_report($1,$2,$3,$4)',[b,'dm','Spam',d])).rejects.toThrow('Forbidden');
});
it('only admin can defer and sends the exact explanation to the reporter', async () => {
  const r=await db.query<{id:string}>('select chat_report($1,$2,$3) id',[b,'conversation','Mesaje abuzive']); const id=r.rows[0]?.id;
  await expect(db.query('select chat_report_decide($1,false,$2)',[id,'Verificăm situația'])).rejects.toThrow('Forbidden');
  await db.exec(`SELECT set_config('test.uid','${e}',false)`);
  await db.query('select chat_report_decide($1,false,$2)',[id,'Verificăm situația']);
  expect((await db.query('select user_id,type,body_ro from notifications')).rows).toEqual([{user_id:a,type:'chat_report_response',body_ro:'Răspuns la raport: Verificăm situația'}]);
  expect((await db.query('select banned from profiles where id=$1',[b])).rows).toEqual([{banned:false}]);
});
it('admin ban is atomic and cannot decide the same report twice', async () => {
  await db.exec(`SELECT set_config('test.uid','${a}',false)`);
  const r=await db.query<{id:string}>('select chat_report($1,$2,$3) id',[b,'conversation','Abuz repetat']); const id=r.rows[0]?.id;
  await db.exec(`SELECT set_config('test.uid','${e}',false)`);
  await db.query('select chat_report_decide($1,true,$2)',[id,'Cont blocat pentru abuz']);
  expect((await db.query('select banned from profiles where id=$1',[b])).rows).toEqual([{banned:true}]);
  await expect(db.query('select chat_report_decide($1,true,$2)',[id,'Cont blocat pentru abuz'])).rejects.toThrow('Unavailable');
});