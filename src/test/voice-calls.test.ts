import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, expect, it } from 'vitest';
const db = new PGlite();
const a='11111111-1111-4111-8111-111111111111', b='22222222-2222-4222-8222-222222222222', outsider='33333333-3333-4333-8333-333333333333';
let id: string;
async function uid(u: string) { await db.query("select set_config('test.uid',$1,false)",[u]); }
async function act(action: string, call: string | null = null, peer: string | null = null) {
  return (await db.query<{ c: { id: string; status: string; peerId: string } }>('select voice_call($1,$2,$3) c',[action,call,peer])).rows[0]?.c;
}
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$; CREATE TABLE profiles(id uuid PRIMARY KEY,banned boolean,ff_nickname text,avatar_url text); CREATE TABLE allowed(a uuid,b uuid); CREATE FUNCTION dm_allowed(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT EXISTS(SELECT 1 FROM allowed WHERE a=$1 AND b=$2) $$; INSERT INTO profiles VALUES('${a}',false,'A',null),('${b}',false,'B',null),('${outsider}',false,'C',null); INSERT INTO allowed VALUES('${a}','${b}'),('${b}','${a}'),('${a}','${outsider}');`);
  await db.exec(readFileSync('drizzle/migrations/0067_private_agora_voice_calls.sql','utf8'));
});
afterAll(() => db.close());
it('only eligible conversations can initiate calls', async () => {
  await uid(b); await expect(act('start',null,outsider)).rejects.toThrow('Forbidden');
  await uid(a); const c=await act('start',null,b); expect(c?.status).toBe('ringing'); expect(c?.peerId).toBe(b); if (!c) throw Error('Missing call'); id=c.id;
});
it('only the recipient can accept and tokens are gated until acceptance', async () => {
  await uid(a); await expect(act('accept',id)).rejects.toThrow('Forbidden'); await expect(act('join',id)).rejects.toThrow('Call ended');
  await uid(b); expect((await act('accept',id))?.status).toBe('accepted'); expect((await act('join',id))?.peerId).toBe(a);
});
it('outsiders cannot read, accept, join or end a call', async () => {
  await uid(outsider);
  for (const action of ['accept','join','end']) await expect(act(action,id)).rejects.toThrow('Forbidden');
  expect(await act('poll')).toBeNull();
  await db.exec('SET ROLE authenticated'); expect((await db.query('select id from voice_calls')).rows).toEqual([]); await db.exec('RESET ROLE');
});
it('a participant cannot be in two calls simultaneously', async () => {
  await uid(a); await expect(act('start',null,outsider)).rejects.toThrow('Busy');
});
it('either participant can end and ended calls cannot issue access', async () => {
  await uid(b); expect((await act('end',id))?.status).toBe('ended'); await expect(act('join',id)).rejects.toThrow('Call ended');
});
it('unanswered calls expire instead of leaving the player busy', async () => {
  await uid(a); const c=await act('start',null,b); if (!c) throw Error('Missing call');
  await db.query("update voice_calls set created_at=now()-interval '61 seconds' where id=$1",[c.id]);
  expect((await act('poll',c.id))?.status).toBe('missed');
  expect((await act('start',null,b))?.status).toBe('ringing');
});
it('no anonymous calling or direct client writes are allowed', async () => {
  await uid(''); await expect(act('poll')).rejects.toThrow('Forbidden');
  expect((await db.query("select has_function_privilege('anon','voice_call(text,uuid,uuid)','EXECUTE') ok,has_table_privilege('authenticated','voice_calls','INSERT') writes")).rows).toEqual([{ok:false,writes:false}]);
});