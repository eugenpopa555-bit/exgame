import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';

const user = '11111111-1111-4111-8111-111111111111';
const id = '22222222-2222-4222-8222-222222222222';
async function setup() {
 const db = new PGlite();
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
 CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 CREATE TABLE profiles(id uuid PRIMARY KEY,ff_uid text,ff_nickname text,lang text,banned boolean DEFAULT false);
 INSERT INTO profiles VALUES('${user}','123456789','Test','ro',false);
 CREATE TABLE telegram_links(user_id uuid,chat_id bigint); INSERT INTO telegram_links VALUES('${user}',123);
 CREATE TABLE telegram_deliveries(user_id uuid,chat_id bigint,event_key text,body_ro text,body_ru text,destination_path text);
 CREATE FUNCTION has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
 CREATE TABLE game_schedules(game text PRIMARY KEY,reward_mode text); INSERT INTO game_schedules VALUES('diamond-racing','real');
 CREATE TABLE racing_attempts(user_id uuid PRIMARY KEY,last_started_at timestamptz,real_prizes boolean);
 CREATE FUNCTION game_is_open(text) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
 CREATE FUNCTION game_is_unlimited(text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
 CREATE TABLE game_prizes(user_id uuid,diamonds integer); INSERT INTO game_prizes VALUES('${user}',110);
 CREATE TABLE prize_wallets(user_id uuid,balance integer); INSERT INTO prize_wallets VALUES('${user}',572);`);
 await db.exec(readFileSync('drizzle/migrations/0005_password_reset_requests.sql','utf8'));
 await db.exec(readFileSync('drizzle/migrations/0085_telegram_password_recovery.sql','utf8'));
 await db.exec(readFileSync('drizzle/migrations/0126_secure_recovery_and_unverified_racing.sql','utf8'));
 return db;
}
async function reset(db:PGlite,mode='telegram') {
 await db.query(`INSERT INTO password_reset_requests(id,user_id,ff_uid,secret_hash,status,mode,code,code_hash,expires_at) VALUES($1,$2,'123456789','secret','approved',$3,'123456','hash',now()+interval '60 seconds')`,[id,user,mode]);
}
async function consume(db:PGlite,hash='hash') {
 return (await db.query<{r:Record<string,string>}>('SELECT consume_password_reset($1,$2,$3,$4) r',[id,'secret','123456',hash])).rows[0]?.r;
}
describe('approved recovery and racing security boundaries',()=>{
 it('rejects an administrator-approved request even with its exact code and device secret',async()=>{
  const db=await setup();try{await reset(db,'admin');expect(await consume(db)).toEqual({error:'expired'});expect((await db.query<{status:string}>('SELECT status FROM password_reset_requests')).rows[0]?.status).toBe('approved');}finally{await db.close();}
 });
 it('requires the linked Telegram code and consumes it exactly once',async()=>{
  const db=await setup();try{await reset(db);expect(await consume(db,'wrong')).toEqual({error:'bad_code'});expect(await consume(db)).toEqual({userId:user,uid:'123456789'});expect(await consume(db)).toEqual({error:'expired'});}finally{await db.close();}
 });
 it('rejects a banned account even with the correct Telegram code',async()=>{
  const db=await setup();try{await reset(db);await db.exec('UPDATE profiles SET banned=true');expect(await consume(db)).toEqual({error:'expired'});}finally{await db.close();}
 });
 it('never authorizes a password change from a support-ticket secret',async()=>{
  const db=await setup();try{expect((await db.query<{r:unknown}>('SELECT support_consume_code($1,$2,$3) r',[id,'secret','123456'])).rows[0]?.r).toEqual({error:'identity_required'});expect((await db.query<{r:unknown}>('SELECT support_issue_code($1,$2,$3) r',[id,user,'123456'])).rows[0]?.r).toBeNull();}finally{await db.close();}
 });
 it('rejects caller-supplied racing rewards without changing prior prizes or balances',async()=>{
  const db=await setup();try{
   await db.exec(`SELECT set_config('request.jwt.claim.sub','${user}',false); INSERT INTO racing_attempts VALUES('${user}',now()-interval '55 seconds',true);`);
   for(const score of [100,160,999]) expect((await db.query<{r:unknown}>('SELECT report_racing_prize($1) r',[score])).rows[0]?.r).toEqual({recorded:false,test:true,reason:'unverified_score'});
   expect((await db.query('SELECT diamonds FROM game_prizes')).rows).toEqual([{diamonds:110}]);
   expect((await db.query('SELECT balance FROM prize_wallets')).rows).toEqual([{balance:572}]);
   expect((await db.query('SELECT * FROM telegram_deliveries')).rows).toHaveLength(0);
  }finally{await db.close();}
 });
 it('starts new races as practice even when the administrator schedule says real',async()=>{
  const db=await setup();try{await db.exec(`SELECT set_config('request.jwt.claim.sub','${user}',false)`);expect((await db.query<{r:{realPrizes:boolean,allowed:boolean}}> ('SELECT start_racing_attempt() r')).rows[0]?.r).toMatchObject({realPrizes:false,allowed:true});expect((await db.query<{r:{realPrizes:boolean}}>('SELECT racing_status() r')).rows[0]?.r.realPrizes).toBe(false);}finally{await db.close();}
 });
 it('does not expose recovery consumption to anonymous or authenticated callers',async()=>{
  const db=await setup();try{await db.exec('SET ROLE anon');await expect(consume(db)).rejects.toThrow(/permission denied/);await db.exec('RESET ROLE; SET ROLE authenticated');await expect(consume(db)).rejects.toThrow(/permission denied/);}finally{await db.close();}
 });
});
