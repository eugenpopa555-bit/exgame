import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { VOICE_MAX_MS, isChatVoice, voiceType, voiceWave, waveBars, waveCount } from "@/lib/voice";

describe("voice message rules", () => {
  it("records at most three minutes and prefers the format every phone plays", () => {
    expect(VOICE_MAX_MS).toBe(180_000);
    expect(voiceType(() => true)).toMatchObject({ mime: "audio/mp4", ext: "m4a" });
    expect(voiceType((t) => t.startsWith("audio/webm"))).toMatchObject({ mime: "audio/webm", ext: "weba" });
    expect(voiceType(() => false)).toBeNull();
  });
  it("tells voice clips from photos and videos by the stored path", () => {
    expect(isChatVoice("dm/a/b/c.m4a")).toBe(true);
    expect(isChatVoice("dm/a/b/c.weba")).toBe(true);
    expect(isChatVoice("dm/a/b/c.webm")).toBe(false);
    expect(isChatVoice(null)).toBe(false);
  });
  it("draws the loud part taller, keeps silence flat and survives a damaged wave", () => {
    const wave = voiceWave([...Array(50).fill(0.05), ...Array(50).fill(0.5)], 10);
    expect(wave).toBe("55555fffff");
    expect(voiceWave([], 8)).toBe("11111111");
    expect(voiceWave([0, 0.001], 8)).toBe("11111111");
    expect(waveBars("0f0f0f0f", 4)).toEqual([1, 1, 1, 1]);
    expect(waveBars("<script>", 5)).toHaveLength(5);
    expect(waveCount(1000)).toBeLessThan(waveCount(30_000));
    expect(waveCount(30_000)).toBe(40);
  });
});

describe("voice messages in private conversations", () => {
  const a = "11111111-1111-4111-8111-111111111111", b = "22222222-2222-4222-8222-222222222222", c = "33333333-3333-4333-8333-333333333333";
  const clip = `dm/${a}/${b}/44444444-4444-4444-8444-444444444444.m4a`;
  const wave = "123456789abcdef0";
  const db = new PGlite();
  const as = (id: string) => db.exec(`SELECT set_config('test.uid','${id}',false)`);
  beforeAll(async () => {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$; CREATE SCHEMA storage; CREATE TABLE storage.objects(bucket_id text,name text,owner_id text,metadata jsonb);
      CREATE TABLE profiles(id uuid PRIMARY KEY,banned boolean DEFAULT false,ff_nickname text,avatar_url text,ff_level int,ff_guild_id text); CREATE TABLE clans(name text,guild_id text,status text); CREATE TABLE friendships(requester_id uuid,addressee_id uuid,status text); CREATE TABLE player_follows(follower_id uuid,followed_id uuid);
      CREATE TABLE direct_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),sender_id uuid,recipient_id uuid,body text,image_path text,reply_to uuid,deleted boolean DEFAULT false,read_at timestamptz,created_at timestamptz DEFAULT now());
      CREATE FUNCTION dm_allowed(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT $1='${a}'::uuid AND $2='${b}'::uuid $$;
      INSERT INTO profiles(id,ff_nickname) VALUES('${a}','A'),('${b}','B'),('${c}','C');`);
    await db.exec(readFileSync("drizzle/migrations/0140_dm_voice_messages.sql", "utf8"));
    await db.query("insert into storage.objects values('chat-images',$1,$2,$3)", [clip, a, JSON.stringify({ size: 90_000, mimetype: "audio/mp4" })]);
  });
  afterAll(() => db.close());
  it("refuses a voice clip sent as a photo, a wrong length or a forged wave", async () => {
    await as(a);
    await expect(db.query("select dm_send_photo($1,$2)", [b, clip])).rejects.toThrow("Forbidden");
    await expect(db.query("select dm_send_voice($1,$2,$3,$4)", [b, clip, 200_000, wave])).rejects.toThrow("Invalid voice");
    await expect(db.query("select dm_send_voice($1,$2,$3,$4)", [b, clip, 5000, "<b>hello</b>"])).rejects.toThrow("Invalid voice");
    await as(c);
    await expect(db.query("select dm_send_voice($1,$2,$3,$4)", [b, clip, 5000, wave])).rejects.toThrow("Forbidden");
  });
  it("lets only the sender and the recipient listen, and shows the length in the conversation list", async () => {
    await as(a);
    await db.query("select dm_send_voice($1,$2,$3,$4)", [b, clip, 67_000, wave]);
    expect((await db.query("select voice_ms,voice_wave,body from direct_messages")).rows).toEqual([{ voice_ms: 67_000, voice_wave: wave, body: "" }]);
    await as(b);
    expect((await db.query("select dm_photo_access($1,false) ok", [clip])).rows).toEqual([{ ok: true }]);
    expect((await db.query("select last_body from dm_inbox()")).rows).toEqual([{ last_body: "🎤 1:07" }]);
    await as(c);
    expect((await db.query("select dm_photo_access($1,false) ok", [clip])).rows).toEqual([{ ok: false }]);
    expect((await db.query("select has_function_privilege('anon','dm_send_voice(uuid,text,integer,text,uuid)','EXECUTE') ok")).rows).toEqual([{ ok: false }]);
  });
});

describe("voice messages in the clan chat and the open KW chat", () => {
  const a = "11111111-1111-4111-8111-111111111111", b = "22222222-2222-4222-8222-222222222222";
  const clan = "55555555-5555-4555-8555-555555555555", war = "66666666-6666-4666-8666-666666666666";
  const clanClip = `${clan}/44444444-4444-4444-8444-444444444444.m4a`;
  const lobbyClip = `lobby/${war}/${a}/44444444-4444-4444-8444-444444444444.m4a`;
  const wave = "123456789abcdef0";
  const db = new PGlite();
  const as = (id: string) => db.exec(`SELECT set_config('test.uid','${id}',false)`);
  beforeAll(async () => {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$; CREATE SCHEMA storage; CREATE TABLE storage.objects(bucket_id text,name text,owner_id text,metadata jsonb);
      CREATE TABLE profiles(id uuid PRIMARY KEY,banned boolean DEFAULT false,ff_nickname text,avatar_url text,ff_level int,ff_guild_id text); CREATE TABLE clans(name text,guild_id text,status text); CREATE TABLE friendships(requester_id uuid,addressee_id uuid,status text); CREATE TABLE player_follows(follower_id uuid,followed_id uuid);
      CREATE TABLE direct_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),sender_id uuid,recipient_id uuid,body text,image_path text,reply_to uuid,deleted boolean DEFAULT false,read_at timestamptz,created_at timestamptz DEFAULT now());
      CREATE FUNCTION dm_allowed(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
      CREATE TABLE messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),clan_id uuid,user_id uuid,body text,image_path text,reply_to uuid,pinned boolean DEFAULT false,deleted boolean DEFAULT false,edited_at timestamptz,created_at timestamptz DEFAULT now());
      CREATE TABLE clan_wars(id uuid PRIMARY KEY,status text,lobby_closed boolean DEFAULT false);
      CREATE TABLE kw_lobby_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),war_id uuid,user_id uuid,body text NOT NULL,image_path text,created_at timestamptz DEFAULT now());
      CREATE FUNCTION is_clan_leader(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
      CREATE FUNCTION has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
      CREATE FUNCTION kw_lobby_can_close(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
      INSERT INTO profiles(id,ff_nickname) VALUES('${a}','A'),('${b}','B'); INSERT INTO clan_wars VALUES('${war}','open',false);`);
    await db.exec(readFileSync("drizzle/migrations/0140_dm_voice_messages.sql", "utf8"));
    await db.exec(readFileSync("drizzle/migrations/0149_clan_and_kw_lobby_voice_messages.sql", "utf8"));
    await db.exec("CREATE TRIGGER messages_guard BEFORE INSERT OR UPDATE ON messages FOR EACH ROW EXECUTE FUNCTION guard_message()");
    for (const name of [clanClip, lobbyClip]) await db.query("insert into storage.objects values('chat-images',$1,$2,$3)", [name, a, JSON.stringify({ size: 90_000, mimetype: "audio/mp4" })]);
  });
  afterAll(() => db.close());

  it("clan chat accepts the sender's own clip and refuses a forged length, wave or someone else's clip", async () => {
    await as(a);
    await expect(db.query("insert into messages(clan_id,user_id,image_path,voice_ms,voice_wave) values($1,$2,$3,$4,$5)", [clan, a, clanClip, 999_000, wave])).rejects.toThrow("invalid_voice");
    await expect(db.query("insert into messages(clan_id,user_id,image_path) values($1,$2,$3)", [clan, a, clanClip])).rejects.toThrow("invalid_voice");
    await as(b);
    await expect(db.query("insert into messages(clan_id,user_id,image_path,voice_ms,voice_wave) values($1,$2,$3,$4,$5)", [clan, b, clanClip, 5000, wave])).rejects.toThrow("invalid_media");
    await as(a);
    await db.query("insert into messages(clan_id,user_id,image_path,voice_ms,voice_wave) values($1,$2,$3,$4,$5)", [clan, a, clanClip, 5000, wave]);
    await db.query("update messages set voice_ms=1000, body='x'");
    expect((await db.query("select voice_ms,body from messages")).rows).toEqual([{ voice_ms: 5000, body: null }]);
    await db.query("update messages set deleted=true");
    expect((await db.query("select voice_ms,image_path from messages")).rows).toEqual([{ voice_ms: null, image_path: null }]);
  });

  it("open KW chat publishes a voice clip only from its owner while the chat is open", async () => {
    await as(b);
    await expect(db.query("select kw_lobby_send_voice($1,$2,$3,$4)", [war, lobbyClip, 5000, wave])).rejects.toThrow("Forbidden");
    await as(a);
    await expect(db.query("select kw_lobby_send_voice($1,$2,$3,$4)", [war, lobbyClip, 200_000, wave])).rejects.toThrow("Invalid voice");
    await db.query("select kw_lobby_send_voice($1,$2,$3,$4)", [war, lobbyClip, 5000, wave]);
    const read = (await db.query<{ r: { messages: { voiceMs: number; voiceWave: string }[] } }>("select kw_lobby_read($1) r", [war])).rows[0]!.r;
    expect(read.messages).toMatchObject([{ voiceMs: 5000, voiceWave: wave }]);
    await db.exec(`UPDATE clan_wars SET lobby_closed=true`);
    await expect(db.query("select kw_lobby_send_voice($1,$2,$3,$4)", [war, lobbyClip, 5000, wave])).rejects.toThrow("Forbidden");
    expect((await db.query("select has_function_privilege('anon','kw_lobby_send_voice(uuid,text,integer,text)','EXECUTE') ok")).rows).toEqual([{ ok: false }]);
  });
});
