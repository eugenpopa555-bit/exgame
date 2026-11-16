import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, expect, it } from 'vitest';
const db = new PGlite();
const a='11111111-1111-4111-8111-111111111111', b='22222222-2222-4222-8222-222222222222', w='33333333-3333-4333-8333-333333333333';
const path=`lobby/${w}/${a}/44444444-4444-4444-8444-444444444444.jpg`;
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$; CREATE SCHEMA storage; CREATE TABLE storage.objects(bucket_id text,name text,owner_id text,metadata jsonb); ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY; CREATE TABLE profiles(id uuid PRIMARY KEY,banned boolean,ff_nickname text,avatar_url text,ff_level int); CREATE TABLE clan_wars(id uuid PRIMARY KEY,status text,lobby_closed boolean); CREATE TABLE kw_lobby_messages(id uuid DEFAULT gen_random_uuid(),war_id uuid,user_id uuid,body text,created_at timestamptz DEFAULT now()); CREATE FUNCTION kw_lobby_can_close(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$; INSERT INTO profiles(id,banned) VALUES('${a}',false),('${b}',false); INSERT INTO clan_wars VALUES('${w}','open',false); SELECT set_config('test.uid','${a}',false);`);
  await db.exec(readFileSync('drizzle/migrations/0066_kw_lobby_photos.sql','utf8'));
});
afterAll(() => db.close());
it('publishes only the uploaded owner photo and returns it through the lobby', async () => {
  await expect(db.query('select kw_lobby_send_photo($1,$2)',[w,path])).rejects.toThrow('Invalid photo');
  await db.query('insert into storage.objects values($1,$2,$3,$4)',['chat-images',path,a,JSON.stringify({size:100,mimetype:'image/jpeg'})]);
  await db.query('select kw_lobby_send_photo($1,$2)',[w,path]);
  const result=await db.query<{data:{messages:{imagePath:string}[]}}>('select kw_lobby_read($1) data',[w]);
  expect(result.rows[0]?.data.messages[0]?.imagePath).toBe(path);
});
it('rejects forged upload ownership and closed-lobby uploads', async () => {
  await db.exec(`SELECT set_config('test.uid','${b}',false)`);
  await expect(db.query('select kw_lobby_send_photo($1,$2)',[w,path])).rejects.toThrow('Forbidden');
  await db.exec(`SELECT set_config('test.uid','${a}',false); UPDATE clan_wars SET lobby_closed=true`);
  expect((await db.query('select kw_lobby_photo_access($1,true) ok',[path])).rows).toEqual([{ok:false}]);
});
it('does not expose photos to signed-out players or grant anonymous publication', async () => {
  await db.exec(`SELECT set_config('test.uid','',false)`);
  expect((await db.query('select kw_lobby_photo_access($1,false) ok',[path])).rows).toEqual([{ok:false}]);
  expect((await db.query("select has_function_privilege('anon','kw_lobby_send_photo(uuid,text,text)','EXECUTE') ok")).rows).toEqual([{ok:false}]);
});