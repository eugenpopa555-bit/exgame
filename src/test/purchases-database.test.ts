import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, expect, it } from 'vitest';
const db = new PGlite();
const a='11111111-1111-4111-8111-111111111111', b='22222222-2222-4222-8222-222222222222';
beforeAll(async () => {
  await db.exec(`CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$; CREATE FUNCTION public.has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('test.admin',true)='true' $$; GRANT USAGE ON SCHEMA auth TO authenticated; CREATE TABLE shop_products(id uuid,name text,image_path text,region text);`);
  await db.exec(readFileSync('drizzle/migrations/0074_xsolla_sandbox_orders.sql','utf8'));
  await db.exec(readFileSync('drizzle/migrations/0075_xsolla_purchase_history.sql','utf8').replace('ALTER PUBLICATION supabase_realtime ADD TABLE public.xsolla_orders;',''));
  await db.exec(`INSERT INTO xsolla_orders(user_id,product_id,diamonds,recipient_uid,amount) VALUES('${a}','${a}',110,'12345678',0.84),('${b}','${b}',110,'87654321',0.84);`);
});
afterAll(() => db.close());
it('RLS hides another player orders', async () => {
  await db.exec(`SET ROLE authenticated; SELECT set_config('test.uid','${a}',false); SELECT set_config('test.admin','false',false);`);
  expect((await db.query('SELECT user_id FROM xsolla_orders')).rows).toEqual([{user_id:a}]);
  await db.exec('RESET ROLE');
});
it('RLS allows all purchases only for verified admins', async () => {
  await db.exec(`SET ROLE authenticated; SELECT set_config('test.admin','true',false);`);
  expect((await db.query('SELECT user_id FROM xsolla_orders')).rows).toHaveLength(2);
  await db.exec('RESET ROLE');
});
it('players cannot alter payment status', async () => {
  await db.exec('SET ROLE authenticated');
  await expect(db.exec("UPDATE xsolla_orders SET status='paid'")).rejects.toThrow('permission denied');
  await db.exec('RESET ROLE');
});
it('the database refuses delivered Sandbox diamonds', async () => {
  await expect(db.exec("UPDATE xsolla_orders SET delivery_status='delivered' WHERE sandbox")).rejects.toThrow('xsolla_sandbox_no_delivery');
});