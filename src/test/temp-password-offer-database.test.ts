import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

const db = new PGlite();
const player = '11111111-1111-4111-8111-111111111111', admin = '33333333-3333-4333-8333-333333333333';
beforeAll(async () => {
  await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;');
  await db.exec(readFileSync('drizzle/migrations/0186_temp_password_offers.sql', 'utf8'));
});
beforeEach(async () => { await db.exec('DELETE FROM temp_password_offers'); });
afterAll(() => db.close());
async function one<T>(query: string, args: unknown[] = []) { return (await db.query<{ r: T }>(query, args)).rows[0]!.r; }
const put = (uid = '123456') => one<string>('SELECT temp_password_offer_put($1,$2,$3) AS r', [admin, player, uid]);
const pending = (uid = '123456') => one<boolean>('SELECT temp_password_offer_pending($1) AS r', [uid]);
const claim = (uid = '123456') => one<string | null>('SELECT temp_password_offer_claim($1) AS r', [uid]);

it('an offer exists only after the administrator sends it and only for that ID', async () => {
  expect(await pending()).toBe(false);
  expect(await claim()).toBeNull();
  await put();
  expect(await pending()).toBe(true);
  expect(await pending('999999')).toBe(false);
  expect(await claim('999999')).toBeNull();
});

it('an offer can be used a single time', async () => {
  await put();
  expect(await claim()).toBe(player);
  expect(await pending()).toBe(false);
  expect(await claim()).toBeNull();
});

it('an offer stops working after 10 minutes', async () => {
  const until = Date.parse(await put());
  expect(Math.round((until - Date.now()) / 60000)).toBe(10);
  await db.exec("UPDATE temp_password_offers SET expires_at = now() - interval '1 second'");
  expect(await pending()).toBe(false);
  expect(await claim()).toBeNull();
});

it('sending again closes the earlier offer so only one is ever open', async () => {
  await put(); await put();
  expect(await one<number>('SELECT count(*)::int AS r FROM temp_password_offers WHERE consumed_at IS NULL')).toBe(1);
  expect(await claim()).toBe(player);
  expect(await claim()).toBeNull();
});

it('players cannot call the offer functions themselves', async () => {
  for (const role of ['anon', 'authenticated']) {
    expect(await one<boolean>("SELECT has_function_privilege($1,'temp_password_offer_claim(text)','execute') AS r", [role])).toBe(false);
    expect(await one<boolean>("SELECT has_table_privilege($1,'temp_password_offers','select') AS r", [role])).toBe(false);
  }
});
