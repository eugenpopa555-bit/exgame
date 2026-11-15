import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

describe('administrator link fan-out', () => {
  it('saves the exact link to inbox and Telegram atomically and rejects unsafe links and unauthorized callers', async () => {
    const db = new PGlite();
    try {
      await db.exec(`
        CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
        CREATE SCHEMA storage;
        CREATE TABLE storage.objects(bucket_id text,name text,owner_id text);
        CREATE TABLE profiles(id uuid,banned boolean);
        CREATE FUNCTION has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT $1='11111111-1111-4111-8111-111111111111'::uuid $$;
        CREATE TABLE notifications(id uuid DEFAULT gen_random_uuid(),user_id uuid,type text,actor_name text,body_ro text,body_ru text,image_path text);
        CREATE TABLE telegram_deliveries(notification_id uuid,image_path text);
        CREATE TABLE push_deliveries(event_key text,image_path text);
        CREATE TABLE audit_logs(admin_id uuid,action text,target text,details jsonb);
        CREATE FUNCTION queue_global_phone_push(text,text,uuid) RETURNS integer LANGUAGE sql AS $$ SELECT 0 $$;
        CREATE FUNCTION mirror_note() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN INSERT INTO telegram_deliveries(notification_id) VALUES(NEW.id); RETURN NEW; END $$;
        CREATE TRIGGER mirror_note AFTER INSERT ON notifications FOR EACH ROW EXECUTE FUNCTION mirror_note();
        INSERT INTO profiles VALUES('11111111-1111-4111-8111-111111111111',false),('22222222-2222-4222-8222-222222222222',false),('33333333-3333-4333-8333-333333333333',true);
      `);
      await db.exec(readFileSync('drizzle/migrations/0050_admin_announcement_links.sql', 'utf8'));
      const args = ['Anunț', '', '44444444-4444-4444-8444-444444444444', '11111111-1111-4111-8111-111111111111', null, 'TikTok', 'https://www.tiktok.com/@exgaming'];
      const result = await db.query('SELECT * FROM send_global_announcement_with_link($1,$2,$3,$4,$5,$6,$7)', args);
      expect(result.rows).toEqual([{ recipients: 2, queued: 0 }]);
      const inbox = await db.query('SELECT link_label,link_url FROM notifications');
      const telegram = await db.query('SELECT link_label,link_url FROM telegram_deliveries');
      expect(inbox.rows).toEqual(Array(2).fill({ link_label: 'TikTok', link_url: 'https://www.tiktok.com/@exgaming' }));
      expect(telegram.rows).toEqual(inbox.rows);
      for (const url of ['javascript:alert(1)', 'https://user:secret@example.org', 'http://example.org']) {
        await expect(db.query('SELECT * FROM send_global_announcement_with_link($1,$2,$3,$4,$5,$6,$7)', [...args.slice(0, 6), url])).rejects.toThrow('Invalid HTTPS link');
      }
      const unauthorized = [...args];
      unauthorized[3] = '22222222-2222-4222-8222-222222222222';
      await expect(db.query('SELECT * FROM send_global_announcement_with_link($1,$2,$3,$4,$5,$6,$7)', unauthorized)).rejects.toThrow('Forbidden');
      expect((await db.query('SELECT count(*)::integer AS count FROM notifications')).rows).toEqual([{ count: 2 }]);
      expect((await db.query("SELECT has_function_privilege('authenticated','send_global_announcement_with_link(text,text,uuid,uuid,text,text,text)','EXECUTE') AS allowed")).rows).toEqual([{ allowed: false }]);
    } finally { await db.close(); }
  });
});