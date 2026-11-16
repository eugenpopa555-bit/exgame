import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, it, expect } from "vitest";
const a = "11111111-1111-4111-8111-111111111111", b = "22222222-2222-4222-8222-222222222222", c = "33333333-3333-4333-8333-333333333333";
const path = `dm/${a}/${b}/44444444-4444-4444-8444-444444444444.webp`;
const db = new PGlite();
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$; CREATE SCHEMA storage; CREATE TABLE storage.objects(bucket_id text,name text,owner_id text,metadata jsonb); ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY; CREATE TABLE profiles(id uuid PRIMARY KEY,banned boolean); CREATE TABLE messages(id uuid PRIMARY KEY,clan_id uuid,deleted boolean); CREATE TABLE direct_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),sender_id uuid,recipient_id uuid,body text,reply_to uuid,deleted boolean DEFAULT false); CREATE FUNCTION dm_allowed(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT $1='${a}'::uuid AND $2='${b}'::uuid $$; CREATE FUNCTION is_active_member(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT $2 IN('${a}'::uuid,'${b}'::uuid) $$; INSERT INTO profiles VALUES('${a}',false),('${b}',false),('${c}',false); SELECT set_config('test.uid','${a}',false);`);
  await db.exec(readFileSync("drizzle/migrations/0056_chat_photos_and_clan_likes.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0061_chat_camera_jpeg_support.sql", "utf8"));
});
afterAll(() => db.close());
it("camera JPEGs can be sent by their owner without exposing them to strangers", async () => {
  const jpeg = path.replace('.webp', '.jpg');
  await db.exec(`SELECT set_config('test.uid','${a}',false)`);
  await db.query("insert into storage.objects values('chat-images',$1,$2,$3)", [jpeg,a,JSON.stringify({size:100,mimetype:"image/jpeg"})]);
  await db.query("select dm_send_photo($1,$2)", [b,jpeg]);
  await db.exec(`SELECT set_config('test.uid','${b}',false)`);
  expect((await db.query("select dm_photo_access($1,false) ok", [jpeg])).rows).toEqual([{ok:true}]);
  await db.exec(`SELECT set_config('test.uid','${c}',false)`);
  expect((await db.query("select dm_photo_access($1,false) ok", [jpeg])).rows).toEqual([{ok:false}]);
  await db.exec(`SELECT set_config('test.uid','${a}',false)`);
});
it("only sender may upload and only participants may read a sent photo", async () => {
  expect((await db.query("select dm_photo_access($1,true) ok", [path])).rows).toEqual([{ ok: true }]);
  await db.query("insert into storage.objects values('chat-images',$1,$2,$3)", [path,a,JSON.stringify({size:100,mimetype:"image/webp"})]);
  await db.query("select dm_send_photo($1,$2)", [b,path]);
  await db.exec(`SELECT set_config('test.uid','${b}',false)`);
  expect((await db.query("select dm_photo_access($1,false) ok,dm_photo_access($1,true) upload", [path])).rows).toEqual([{ok:true,upload:false}]);
  await db.exec(`SELECT set_config('test.uid','${c}',false)`);
  expect((await db.query("select dm_photo_access($1,false) ok", [path])).rows).toEqual([{ok:false}]);
  await expect(db.query("select dm_send_photo($1,$2)", [b,path])).rejects.toThrow("Forbidden");
});
it("clan likes require active membership and toggle without duplicates", async () => {
  const id="55555555-5555-4555-8555-555555555555";
  await db.exec(`INSERT INTO messages VALUES('${id}','${a}',false); SELECT set_config('test.uid','${a}',false)`);
  expect((await db.query("select clan_message_like($1) ok",[id])).rows).toEqual([{ok:true}]);
  expect((await db.query("select clan_message_like($1) ok",[id])).rows).toEqual([{ok:false}]);
  await db.exec(`SELECT set_config('test.uid','${c}',false)`);
  await expect(db.query("select clan_message_like($1)",[id])).rejects.toThrow("Forbidden");
});
it("anonymous callers cannot send photos or like clan messages", async () => {
  expect((await db.query("select has_function_privilege('anon','dm_send_photo(uuid,text,text,uuid)','EXECUTE') photo, has_function_privilege('anon','clan_message_like(uuid)','EXECUTE') likes")).rows).toEqual([{photo:false,likes:false}]);
});