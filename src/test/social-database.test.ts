import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
const a = "11111111-1111-4111-8111-111111111111",
  b = "22222222-2222-4222-8222-222222222222",
  c = "33333333-3333-4333-8333-333333333333";
describe("social SQL access and notifications", () => {
  it("publishes once, alerts only accepted friends, keeps likes off profiles and protects media", async () => {
    const db = new PGlite();
    try {
      await db.exec(
        `CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$; CREATE SCHEMA storage; CREATE TABLE storage.objects(bucket_id text,name text,owner_id text,metadata jsonb); ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY; CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql AS $$ SELECT string_to_array($1,'/') $$; CREATE TABLE profiles(id uuid PRIMARY KEY,ff_nickname text,ff_uid text,ff_level integer,avatar_url text,banned boolean); CREATE TABLE clans(id uuid,name text,status text); CREATE TABLE clan_members(clan_id uuid,user_id uuid,status text); CREATE TABLE friendships(requester_id uuid,addressee_id uuid,status text); CREATE FUNCTION has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$; CREATE TABLE notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,type text,actor_id uuid,actor_name text,body_ro text,body_ru text); CREATE TABLE telegram_links(user_id uuid,chat_id bigint); CREATE TABLE push_devices(user_id uuid,token text); CREATE TABLE telegram_deliveries(user_id uuid,chat_id bigint,event_key text UNIQUE,notification_id uuid,body_ro text,body_ru text,destination_path text); CREATE TABLE push_deliveries(user_id uuid,token text,event_key text UNIQUE,kind text,body_ro text,body_ru text,destination_path text); INSERT INTO profiles VALUES('${a}','A','123456',10,null,false),('${b}','B','234567',20,null,false),('${c}','C','345678',30,null,false); INSERT INTO friendships VALUES('${a}','${b}','accepted'),('${a}','${c}','pending'); INSERT INTO telegram_links VALUES('${b}',123); INSERT INTO push_devices VALUES('${b}','device-b'); SELECT set_config('test.uid','${a}',false);`,
      );
      await db.exec(
        readFileSync("drizzle/migrations/0051_social_stories_posts_and_notifications.sql", "utf8"),
      );
      await db.exec(
        readFileSync("drizzle/migrations/0052_social_notification_story_destination.sql", "utf8"),
      );
      await db.exec(
        readFileSync("drizzle/migrations/0053_social_media_visibility_guard.sql", "utf8"),
      );
      await db.exec(readFileSync("drizzle/migrations/0065_social_repost_telegram_previews.sql", "utf8"));
      const upload = await db.query<{ v: { id: string; path: string } }>(
        "select social_begin('story','image/png',100) v",
      );
      const story = upload.rows[0]?.v;
      if (!story) throw Error("missing");
      await db.query(
        'INSERT INTO storage.objects VALUES(\'social-media\',$1,$2,\'{"size":100,"mimetype":"image/png"}\')',
        [story.path, a],
      );
      await expect(
        db.query("select social_publish($1,$2)", [story.id, "No story caption"]),
      ).rejects.toThrow("Invalid description");
      await db.query("select social_publish($1,$2)", [story.id, ""]);
      await db.query("select social_publish($1,$2)", [story.id, ""]);
      expect((await db.query("select social_kind from notifications")).rows).toEqual([
        { social_kind: "story" },
      ]);
      expect((await db.query("select user_id,type from notifications")).rows).toEqual([
        { user_id: b, type: "social_publish" },
      ]);
      expect((await db.query("select count(*)::int n from telegram_deliveries")).rows).toEqual([
        { n: 1 },
      ]);
      expect((await db.query("select count(*)::int n from push_deliveries")).rows).toEqual([
        { n: 1 },
      ]);
      expect(
        (
          await db.query(
            "select extract(epoch from expires_at-published_at)::int seconds from social_items",
          )
        ).rows,
      ).toEqual([{ seconds: 86400 }]);
      await db.exec(`SELECT set_config('test.uid','${c}',false);`);
      expect(
        (await db.query<{ v: boolean }>("select social_visible($1,$2) v", [story.id, c])).rows[0]
          ?.v,
      ).toBe(true);
      await expect(db.query("select social_action($1,'delete','')", [story.id])).rejects.toThrow(
        "Forbidden",
      );
      await expect(db.query("select social_action($1,'like','')", [story.id])).rejects.toThrow(
        "Post only",
      );
      expect(
        (
          await db.query(
            "select has_function_privilege('anon','social_begin(text,text,bigint)','EXECUTE') v",
          )
        ).rows,
      ).toEqual([{ v: false }]);
      expect(
        (await db.query("select has_table_privilege('authenticated','social_items','INSERT') v"))
          .rows,
      ).toEqual([{ v: false }]);
      await db.exec(`SELECT set_config('test.uid','${a}',false);`);
      const postResult = await db.query<{ v: { id: string; path: string } }>(
        "select social_begin('post','image/png',100) v",
      );
      const post = postResult.rows[0]?.v;
      if (!post) throw Error("missing");
      await db.query(
        'INSERT INTO storage.objects VALUES(\'social-media\',$1,$2,\'{"size":100,"mimetype":"image/png"}\')',
        [post.path, a],
      );
      await db.query("select social_publish($1,$2)", [post.id, "Caption"]);
      await db.exec(`SELECT set_config('test.uid','${b}',false);`);
      for (let n = 0; n < 3; n++) await db.query("select social_action($1,'like','')", [post.id]);
      expect(
        (await db.query("select count(*)::int n from notifications where type='social_like'")).rows,
      ).toEqual([{ n: 1 }]);
      expect((await db.query("select ff_level from profiles where id=$1", [a])).rows).toEqual([
        { ff_level: 10 },
      ]);
      await db.query("select social_action($1,'repost','')", [post.id]);
      const repostNotice = (await db.query<{ id: string }>("select id from notifications where type='social_repost'")).rows[0];
      if (!repostNotice) throw new Error('missing repost notification');
      expect((await db.query("select social_repost_delivery_media($1,$2)->>'path' path", [repostNotice.id, a])).rows).toEqual([{ path: post.path }]);
      expect((await db.query("select social_repost_delivery_media($1,$2) media", [repostNotice.id, c])).rows).toEqual([{ media: null }]);
      await db.exec(`INSERT INTO telegram_links VALUES('${a}',456);`);
      await db.query("insert into telegram_deliveries(user_id,notification_id,event_key) values($1,$2,'repost-test')", [a,repostNotice.id]);
      expect((await db.query("select body_ro from telegram_deliveries where event_key='repost-test'")).rows).toEqual([{body_ro:'Prietenul tău B a repostat o postare.'}]);
      await db.query("update friendships set status='pending' where requester_id=$1 and addressee_id=$2", [a,b]);
      expect((await db.query("select social_repost_delivery_media($1,$2) media", [repostNotice.id,a])).rows).toEqual([{media:null}]);
      await db.query("update friendships set status='accepted' where requester_id=$1 and addressee_id=$2", [a,b]);
      expect((await db.query("select has_function_privilege('authenticated','social_repost_delivery_media(uuid,uuid)','EXECUTE') allowed")).rows).toEqual([{allowed:false}]);
      expect(
        (await db.query("select count(*)::int n from notifications where type='social_repost'"))
          .rows,
      ).toEqual([{ n: 1 }]);
      await db.query("select social_action($1,'comment','Salut EX')", [post.id]);
      const comments = await db.query<{ v: { body: string }[] }>(
        "select social_read_comments($1) v",
        [post.id],
      );
      expect(comments.rows[0]?.v[0]?.body).toBe("Salut EX");
      await db.query("select social_action($1,'block','')", [post.id]);
      expect((await db.query("select social_visible($1,$2) v", [post.id, b])).rows).toEqual([
        { v: false },
      ]);
      const note = (
        await db.query<{ id: string }>(
          "select id from notifications where type='social_publish' and social_item_id=$1",
          [post.id],
        )
      ).rows[0];
      if (!note) throw Error("note missing");
      expect(
        (await db.query("select social_delivery_allowed($1,$2) v", [note.id, b])).rows,
      ).toEqual([{ v: false }]);
      await db.query("update social_items set expires_at=now()-interval '1 second' where id=$1", [
        story.id,
      ]);
      expect((await db.query("select social_visible($1,$2) v", [story.id, a])).rows).toEqual([
        { v: false },
      ]);
      await db.exec(`SELECT set_config('test.uid','${a}',false);`);
      await db.query("select social_action($1,'delete','')", [post.id]);
      expect((await db.query("select social_visible($1,$2) v", [post.id, a])).rows).toEqual([
        { v: false },
      ]);
    } finally {
      await db.close();
    }
  });
});
