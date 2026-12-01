import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, afterAll, expect, it } from 'vitest';
import { greetingSlot, greetingPhotoPath } from '@/lib/telegram-greeting-jobs';

const db = new PGlite();
beforeAll(async () => {
  await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;');
  await db.exec(readFileSync('drizzle/migrations/0115_generated_telegram_greetings.sql', 'utf8'));
  await db.exec(readFileSync('drizzle/migrations/0116_greeting_optional_checkpoint_fields.sql', 'utf8'));
});
beforeEach(async () => {
  await db.exec('DELETE FROM telegram_greeting_images; UPDATE telegram_greeting_control SET paused=false,pause_reason=null,lease_until=null;');
});
afterAll(() => db.close());
async function claim(kind: string, date = '2026-12-01') {
  return (await db.query<{ ok: boolean }>('SELECT claim_telegram_greeting($1,$2) AS ok', [date, kind])).rows[0]?.ok;
}

it('generates only at morning, afternoon and evening Chisinau hours in winter and summer', () => {
  for (const [utc, kind] of [['07', 'morning'], ['12', 'day'], ['19', 'evening']]) {
    expect(greetingSlot(new Date(`2026-12-01T${utc}:00:00Z`))?.kind).toBe(kind);
  }
  expect(greetingSlot(new Date('2026-07-01T06:00:00Z'))?.kind).toBe('morning');
  expect(greetingSlot(new Date('2026-12-01T08:00:00Z'))).toBeUndefined();
});
it('shares exactly one generation per date and period regardless of recipient count', async () => {
  expect(await claim('morning')).toBe(true);
  expect(await claim('morning')).toBe(false);
  await db.query('SELECT finish_telegram_greeting($1,$2,$3)', ['2026-12-01', 'morning', greetingPhotoPath('2026-12-01', 'morning')]);
  expect(await claim('morning')).toBe(false);
  expect(await claim('day')).toBe(true);
  await db.query('SELECT finish_telegram_greeting($1,$2,$3)', ['2026-12-01', 'day', greetingPhotoPath('2026-12-01', 'day')]);
  expect(await claim('evening')).toBe(true);
});
it('locks overlapping periods and never replays an expired unknown generation', async () => {
  expect(await claim('morning')).toBe(true);
  expect(await claim('day')).toBe(false);
  await db.exec("UPDATE telegram_greeting_control SET lease_until=now()-interval '1 minute';");
  expect(await claim('morning')).toBe(false);
  expect((await db.query('SELECT paused,pause_reason FROM telegram_greeting_control')).rows).toEqual([{ paused: true, pause_reason: 'unknown_outcome' }]);
});
it('pauses all future inference after a credit/provider failure without replaying it', async () => {
  expect(await claim('morning')).toBe(true);
  await db.query('SELECT finish_telegram_greeting($1,$2,_reason=>$3)', ['2026-12-01', 'morning', 'ai_402_credits']);
  expect(await claim('day')).toBe(false);
  expect(await claim('morning', '2026-12-02')).toBe(false);
  expect((await db.query('SELECT status,image_path FROM telegram_greeting_images')).rows).toEqual([{ status: 'failed', image_path: null }]);
});
it('rejects arbitrary image paths and browser access to generation records', async () => {
  expect(await claim('morning')).toBe(true);
  await expect(db.query('SELECT finish_telegram_greeting($1,$2,$3)', ['2026-12-01', 'morning', 'private/avatar.jpg'])).rejects.toThrow('invalid_path');
  await db.exec('SET ROLE authenticated;');
  try {
    await expect(db.query('SELECT * FROM telegram_greeting_images')).rejects.toThrow('permission denied');
    await expect(db.query("SELECT claim_telegram_greeting('2026-12-01','morning')")).rejects.toThrow('permission denied');
  } finally { await db.exec('RESET ROLE;'); }
});