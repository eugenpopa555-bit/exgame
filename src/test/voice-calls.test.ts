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
  await db.exec(`CREATE TABLE push_devices(token text,user_id uuid); CREATE TABLE push_deliveries(event_key text,token text,user_id uuid,kind text,body_ro text,body_ru text,destination_path text,status text DEFAULT 'pending');`);
  const migration = readFileSync('drizzle/migrations/0068_agora_video_sessions.sql','utf8').replace('ALTER PUBLICATION supabase_realtime ADD TABLE public.voice_calls;', '');
  await db.exec(migration);
  await db.exec(readFileSync('drizzle/migrations/0069_voice_delivery_recheck.sql','utf8'));
  await db.exec(`CREATE TABLE telegram_links(user_id uuid PRIMARY KEY,chat_id bigint); CREATE TABLE telegram_deliveries(user_id uuid,chat_id bigint,event_key text,body_ro text,body_ru text,destination_path text,status text DEFAULT 'pending',UNIQUE(user_id,event_key)); INSERT INTO telegram_links VALUES('${a}',101),('${b}',102),('${outsider}',103);`);
  await db.exec(readFileSync('drizzle/migrations/0071_conversation_calls_and_missed_alerts.sql','utf8'));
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
  expect((await db.query<{ok: boolean}>("select has_function_privilege('anon','voice_call(text,uuid,uuid)','EXECUTE') ok,has_table_privilege('authenticated','voice_calls','INSERT') writes")).rows).toEqual([{ok:false,writes:false}]);
});
it('video kind is persisted and connection time waits for both media confirmations', async () => {
  await db.exec("UPDATE voice_calls SET status='ended' WHERE status IN('ringing','accepted')");
  await uid(a);
  const c = (await db.query<{ c: {id: string; mediaKind: string; connectedAt: string | null} }>("select voice_session('start',null,$1,'video') c",[b])).rows[0]?.c;
  if (!c) throw Error('Missing video call');
  expect(c.mediaKind).toBe('video'); expect(c.connectedAt).toBeNull();
  await uid(b); await db.query("select voice_session('accept',$1)",[c.id]);
  await uid(outsider); await expect(db.query("select voice_session('joined',$1)",[c.id])).rejects.toThrow('Forbidden');
  await uid(a); await db.query("select voice_session('joined',$1)",[c.id]);
  expect((await db.query<{ connected_at: string | null }>('select connected_at from voice_calls where id=$1',[c.id])).rows[0]?.['connected_at']).toBeNull();
  await uid(b); await db.query("select voice_session('joined',$1)",[c.id]);
  expect((await db.query<{ connected_at: string | null }>('select connected_at from voice_calls where id=$1',[c.id])).rows[0]?.['connected_at']).not.toBeNull();
  await act('end', c.id);
});
it('phone call delivery is recipient-only, ringing-only and service-only', async () => {
  await uid(a); const c=await act('start',null,b); if (!c) throw Error('Missing call');
  expect((await db.query<{ ok: boolean }>('select voice_delivery_allowed($1,$2) ok',[c.id,b])).rows[0]?.['ok']).toBe(true);
  expect((await db.query<{ ok: boolean }>('select voice_delivery_allowed($1,$2) ok',[c.id,outsider])).rows[0]?.['ok']).toBe(false);
  await act('end',c.id);
  expect((await db.query<{ ok: boolean }>('select voice_delivery_allowed($1,$2) ok',[c.id,b])).rows[0]?.['ok']).toBe(false);
  expect((await db.query<{ok: boolean}>("select has_function_privilege('authenticated','voice_delivery_allowed(uuid,uuid)','EXECUTE') ok")).rows[0]?.['ok']).toBe(false);
});

it('unanswered cancellation creates one recipient-only missed-call Telegram alert and exact history', async () => {
  await db.exec("UPDATE voice_calls SET status='ended' WHERE status IN('ringing','accepted')");
  await uid(a); const c=await act('start',null,b); if (!c) throw Error('Missing call');
  expect((await act('end',c.id))?.status).toBe('missed');
  await act('end',c.id);
  const q=await db.query('select user_id,body_ro,destination_path from telegram_deliveries where missed_call_id=$1',[c.id]);
  expect(q.rows).toEqual([{user_id:b,body_ro:'Ai pierdut un apel de la A.',destination_path:`/mesaje?dm=${a}`}]);
  const own=await db.query<{id:string}>('select id from voice_history($1)',[b]);
  expect(own.rows.map(r=>r.id)).toContain(c.id);
  expect((await db.query('select id from voice_history($1)',[outsider])).rows).toEqual([]);
  await uid(outsider); expect((await db.query('select id from voice_history($1)',[a])).rows).toEqual([]);
});

it('scheduled expiry marks an unanswered call missed without either phone polling', async () => {
  await uid(a); const c=await act('start',null,b); if (!c) throw Error('Missing call');
  await db.query("update voice_calls set created_at=now()-interval '61 seconds' where id=$1",[c.id]);
  await db.exec('select expire_unanswered_calls(); select expire_unanswered_calls();');
  expect((await db.query('select status from voice_calls where id=$1',[c.id])).rows).toEqual([{status:'missed'}]);
  expect((await db.query('select user_id from telegram_deliveries where missed_call_id=$1',[c.id])).rows).toEqual([{user_id:b}]);
});

it('accepted and refused calls never send a missed-call alert', async () => {
  await uid(a); const c=await act('start',null,b); if (!c) throw Error('Missing call');
  await uid(b); await act('accept',c.id); await act('end',c.id);
  expect((await db.query('select user_id from telegram_deliveries where missed_call_id=$1',[c.id])).rows).toEqual([]);
  await uid(a); const declined=await act('start',null,b); if (!declined) throw Error('Missing call');
  await uid(b); await act('decline',declined.id);
  expect((await db.query('select user_id from telegram_deliveries where missed_call_id=$1',[declined.id])).rows).toEqual([]);
});

it('missed-call delivery rejects other recipients and revoked conversation access', async () => {
  await uid(a); const c=await act('start',null,b); if (!c) throw Error('Missing call'); await act('end',c.id);
  expect((await db.query('select missed_call_delivery_allowed($1,$2) ok',[c.id,outsider])).rows).toEqual([{ok:false}]);
  await db.query('delete from allowed where a=$1 and b=$2',[a,b]);
  expect((await db.query('select missed_call_delivery_allowed($1,$2) ok',[c.id,b])).rows).toEqual([{ok:false}]);
  expect((await db.query("select has_function_privilege('authenticated','expire_unanswered_calls()','EXECUTE') ok")).rows).toEqual([{ok:false}]);
});
