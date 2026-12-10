import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';

const db = new PGlite();
const owner = '11111111-1111-4111-8111-111111111111';
const outsider = '22222222-2222-4222-8222-222222222222';
const thread = '33333333-3333-4333-8333-333333333333';
async function session(user: string, id: string) {
  await db.query("select set_config('test.uid',$1,false),set_config('test.session',$2,false)", [user, id]);
}
async function action(name: string, code = '') {
  return (await db.query<{ result: string }>('select ai_thread_code($1,$2,$3) result', [thread, name, code])).rows[0]?.result;
}
beforeAll(async () => {
  // Hash primitive is stubbed only here: these tests exercise access/attempt rules, not PostgreSQL's bcrypt implementation.
  await db.exec(`CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth; CREATE SCHEMA extensions; CREATE SCHEMA storage;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('session_id',nullif(current_setting('test.session',true),''),'sub',auth.uid()) $$;
    CREATE FUNCTION extensions.gen_salt(text,integer) RETURNS text LANGUAGE sql AS $$ SELECT 'test'::text $$;
    CREATE FUNCTION extensions.crypt(text,text) RETURNS text LANGUAGE sql AS $$ SELECT md5($1) $$;
    CREATE TABLE ai_threads(id uuid PRIMARY KEY,user_id uuid,title text,pinned boolean DEFAULT false,archived boolean DEFAULT false);
    CREATE TABLE ai_messages(thread_id uuid,user_id uuid,attachments jsonb);
    ALTER TABLE ai_messages ENABLE ROW LEVEL SECURITY; GRANT SELECT ON ai_messages TO authenticated;
    CREATE POLICY "Players read own AI messages" ON ai_messages USING(auth.uid()=user_id);
    CREATE TABLE storage.objects(bucket_id text,name text); ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql AS $$ SELECT string_to_array($1,'/') $$;
    CREATE POLICY "ai chat read own folder" ON storage.objects USING(true);
    INSERT INTO ai_threads(id,user_id,title) VALUES('${thread}','${owner}','Private');
    INSERT INTO ai_messages VALUES('${thread}','${owner}','[{"path":"${owner}/private.jpg"}]');`);
  await db.exec(readFileSync('drizzle/migrations/0137_ai_conversation_code_protection.sql', 'utf8'));
  await db.exec(readFileSync('drizzle/migrations/0138_ai_code_verified_session_compatibility.sql', 'utf8'));
});
afterAll(() => db.close());
it('requires ownership and a valid code to protect a conversation', async () => {
  await session(outsider, 'other'); expect(await action('set', '123456')).toBe('denied');
  await session(owner, 'first'); expect(await action('set', '123')).toBe('invalid');
  expect(await action('set', '123456')).toBe('ok'); expect(await action('status')).toBe('locked');
  await db.exec('SET ROLE authenticated');
  expect((await db.query('select * from ai_messages')).rows).toEqual([]);
  await expect(db.query('select * from ai_thread_locks')).rejects.toThrow('permission denied');
  await db.exec('RESET ROLE');
});
it('blocks five wrong attempts, then unlocks only the verified session', async () => {
  for (let i = 0; i < 5; i++) expect(await action('unlock', '000000')).toBe('wrong');
  expect(await action('unlock', '123456')).toBe('blocked');
  await db.exec("UPDATE ai_thread_locks SET blocked_until=now()-interval '1 minute'");
  expect(await action('unlock', '123456')).toBe('ok'); expect(await action('status')).toBe('open');
  await db.exec('SET ROLE authenticated'); expect((await db.query('select * from ai_messages')).rows).toHaveLength(1); await db.exec('RESET ROLE');
  await session(owner, 'second'); expect(await action('status')).toBe('locked');
  expect((await db.query<{ ok: boolean }>("select ai_file_can_read($1) ok", [`${owner}/private.jpg`])).rows[0]?.ok).toBe(false);
});
it('expires or closes access and requires the code to remove protection', async () => {
  await session(owner, 'first');
  await db.exec("UPDATE ai_thread_unlocks SET expires_at=now()-interval '1 minute'");
  expect(await action('status')).toBe('locked'); expect(await action('remove', '000000')).toBe('wrong');
  expect(await action('unlock', '123456')).toBe('ok'); expect(await action('close')).toBe('ok'); expect(await action('status')).toBe('locked');
  expect(await action('remove', '123456')).toBe('ok'); expect(await action('status')).toBe('open');
});