import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { recoverySeconds } from '../lib/password-recovery';

it('expires the Telegram countdown at exactly 60 seconds', () => {
  expect(recoverySeconds('2026-11-20T01:01:00Z', Date.parse('2026-11-20T01:00:00Z'))).toBe(60);
  expect(recoverySeconds('2026-11-20T01:01:00Z', Date.parse('2026-11-20T01:00:59Z'))).toBe(1);
  expect(recoverySeconds('2026-11-20T01:01:00Z', Date.parse('2026-11-20T01:01:00Z'))).toBe(0);
});

describe('private Telegram recovery', () => {
  const user = '11111111-1111-4111-8111-111111111111';
  async function setup() {
    const db = new PGlite();
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE TABLE profiles(id uuid PRIMARY KEY,ff_uid text,ff_nickname text,lang text,banned boolean DEFAULT false);
      INSERT INTO profiles VALUES('${user}','123456789','Test','ro',false);
      CREATE TABLE telegram_links(user_id uuid,chat_id bigint);
      CREATE TABLE telegram_deliveries(user_id uuid,chat_id bigint,event_key text,body_ro text,body_ru text,destination_path text);
      CREATE FUNCTION has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;`);
    await db.exec(readFileSync('drizzle/migrations/0005_password_reset_requests.sql','utf8'));
    await db.exec(readFileSync('drizzle/migrations/0085_telegram_password_recovery.sql','utf8'));
    const security = readFileSync('drizzle/migrations/0126_secure_recovery_and_unverified_racing.sql','utf8');
    await db.exec(security.slice(0, security.indexOf('CREATE OR REPLACE FUNCTION public.support_consume_code')));
    return db;
  }
  async function create(db: PGlite) {
    const result = await db.query<{ r: { id: string; expiresAt: string } | null }>(`SELECT create_telegram_reset('123456789','secret','hash') r`);
    return result.rows[0]?.r;
  }
  it('sends no code for an account without a previously linked Telegram', async () => {
    const db = await setup();
    try { expect(await create(db)).toBeNull(); expect((await db.query('SELECT * FROM password_reset_requests')).rows).toHaveLength(0); }
    finally { await db.close(); }
  });
  it('uses a 60-second server deadline and requires waiting before resending', async () => {
    const db = await setup();
    try {
      await db.exec(`INSERT INTO telegram_links VALUES('${user}',123);`);
      const result = await create(db);
      expect(result?.id).toBeTruthy();
      const ttl = await db.query<{ seconds: number }>('SELECT extract(epoch from expires_at-created_at)::float8 seconds FROM password_reset_requests');
      expect(ttl.rows[0]?.seconds).toBeCloseTo(60, 0);
      expect(await create(db)).toBeNull();
      await db.exec(`UPDATE password_reset_requests SET created_at=now()-interval '61 seconds';`);
      expect((await create(db))?.id).not.toBe(result?.id);
    } finally { await db.close(); }
  });
  it('rejects expired codes, unknown device secrets and replay, and consumes a valid code once', async () => {
    const db = await setup();
    try {
      await db.exec(`INSERT INTO telegram_links VALUES('${user}',123);`);
      const row = await create(db);
      if (!row) throw new Error('Missing recovery fixture');
      await db.exec(`UPDATE password_reset_requests SET status='approved';`);
      const consume = async (secret='secret', hash='hash') => (await db.query<{ r: Record<string,string> }>('SELECT consume_password_reset($1,$2,$3,$4) r',[row.id,secret,'123456',hash])).rows[0]?.r;
      expect(await consume('other')).toEqual({error:'expired'});
      expect(await consume('secret','wrong')).toEqual({error:'bad_code'});
      await db.exec(`UPDATE password_reset_requests SET expires_at=now();`);
      expect(await consume()).toEqual({error:'expired'});
      await db.exec(`UPDATE password_reset_requests SET expires_at=now()+interval '60 seconds';`);
      expect(await consume()).toEqual({userId:user,uid:'123456789'});
      expect(await consume()).toEqual({error:'expired'});
    } finally { await db.close(); }
  });
  it('blocks consumption after unlinking Telegram or five wrong attempts', async () => {
    const db = await setup();
    try {
      await db.exec(`INSERT INTO telegram_links VALUES('${user}',123);`);
      const row = await create(db);
      if (!row) throw new Error('Missing recovery fixture');
      await db.exec(`UPDATE password_reset_requests SET status='approved'; DELETE FROM telegram_links;`);
      const consume = async (hash='hash') => (await db.query<{ r: Record<string,string> }>('SELECT consume_password_reset($1,$2,$3,$4) r',[row.id,'secret','123456',hash])).rows[0]?.r;
      expect(await consume()).toEqual({error:'expired'});
      await db.exec(`INSERT INTO telegram_links VALUES('${user}',123);`);
      for(let i=0;i<5;i++) expect(await consume('wrong')).toEqual({error:'bad_code'});
      expect(await consume()).toEqual({error:'expired'});
      await db.exec('SET ROLE anon;');
      await expect(consume()).rejects.toThrow(/permission denied/);
    } finally { await db.close(); }
  });
});