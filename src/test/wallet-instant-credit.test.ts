import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { isWalletError, walletAuditSchema } from '@/lib/wallet-admin';

const db = new PGlite();
const player = '11111111-1111-4111-8111-111111111111';
const admin = '33333333-3333-4333-8333-333333333333';
const blocked = '44444444-4444-4444-8444-444444444444';

beforeAll(async () => {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('app.user',true),'')::uuid$$;
    CREATE FUNCTION public.has_role(u uuid,r text) RETURNS boolean LANGUAGE sql AS $$SELECT u='${admin}'::uuid AND r='superadmin'$$;
    CREATE TABLE public.profiles(id uuid PRIMARY KEY,banned boolean DEFAULT false,ff_status text DEFAULT 'verified',ff_uid text,ff_region text DEFAULT 'RU',ff_nickname text,ff_level integer,avatar_url text,created_at timestamptz DEFAULT now());
    CREATE TABLE public.game_prizes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,game text,diamonds integer,prize_label text,status text DEFAULT 'pending',source_key text,delivered_at timestamptz,delivered_by uuid,created_at timestamptz DEFAULT now());
    CREATE TABLE public.game_reward_orders(user_id uuid,source_id text,diamonds integer,status text DEFAULT 'pending');
    CREATE TABLE public.telegram_links(user_id uuid PRIMARY KEY,chat_id bigint UNIQUE);
    CREATE TABLE public.telegram_deliveries(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,chat_id bigint,event_key text,body_ro text,body_ru text,destination_path text,status text DEFAULT 'pending',UNIQUE(user_id,event_key));
    CREATE TABLE public.social_items(id uuid PRIMARY KEY,user_id uuid,kind text,status text DEFAULT 'draft');
    CREATE TABLE public.audit_logs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),admin_id uuid,action text,target text,details jsonb);
    CREATE TABLE public.wheel_gifts(ff_uid text PRIMARY KEY,diamonds integer,claimed_at timestamptz);
  `);
  for (const file of ['0076_activity_calendar_manual_rewards', '0098_free_prize_wallet', '0104_wallet_totals_and_confirmed_withdrawal_announcements', '0105_wallet_player_winnings', '0106_activity_prize_wallet_choices', '0122_wallet_auto_bank_and_win_posts', '0127_wallet_instant_credit_and_admin_audit'])
    await db.exec(readFileSync(`drizzle/migrations/${file}.sql`, 'utf8'));
});
beforeEach(async () => {
  await db.exec(`DELETE FROM prize_wallet_ledger; DELETE FROM prize_withdrawals; DELETE FROM prize_wallets; DELETE FROM game_reward_orders; DELETE FROM game_prizes; DELETE FROM activity_audit; DELETE FROM activity_claims; DELETE FROM profiles;
    INSERT INTO profiles(id,ff_uid,banned) VALUES('${player}','10001',false),('${admin}','10003',false),('${blocked}','10004',true);`);
});
afterAll(() => db.close());
async function balance(id = player) { return (await db.query<{ balance: number }>('SELECT balance FROM prize_wallets WHERE user_id=$1', [id])).rows[0]?.balance ?? 0; }
async function audit(uid: string, by = admin) {
  const out = (await db.query<{ a: unknown }>('SELECT admin_wallet_audit($1,$2) AS a', [by, uid])).rows[0]?.a;
  return out === null ? null : walletAuditSchema.parse(out);
}

it('puts every game win and the activity prize into the wallet the moment it is won', async () => {
  await db.exec(`INSERT INTO game_prizes(user_id,game,diamonds,source_key) VALUES('${player}','lucky-wheel',572,'w1');`);
  expect(await balance()).toBe(572);
  await db.exec(`INSERT INTO game_prizes(user_id,game,diamonds,source_key) VALUES('${player}','diamond-racing',110,'r1');
    INSERT INTO activity_claims(user_id,ff_uid,status) VALUES('${player}','10001','pending');`);
  expect(await balance()).toBe(792);
  expect((await db.query<{ n: number }>('SELECT count(*)::int AS n FROM prize_wallet_ledger WHERE user_id=$1', [player])).rows[0]?.n).toBe(3);
});
it('keeps vouchers, supplier-managed prizes and blocked accounts out of the spendable diamond balance', async () => {
  await db.exec(`INSERT INTO game_prizes(user_id,game,diamonds,prize_label) VALUES('${player}','russian-draughts',450,'Voucher săptămânal');
    BEGIN; INSERT INTO game_prizes(user_id,game,diamonds,source_key) VALUES('${player}','lucky-wheel',1166,'w4');
    INSERT INTO game_reward_orders(user_id,source_id,diamonds) VALUES('${player}','w4',1166); COMMIT;
    INSERT INTO game_prizes(user_id,game,diamonds,source_key) VALUES('${blocked}','lucky-wheel',110,'w5');`);
  expect(await balance()).toBe(0);
  expect(await balance(blocked)).toBe(0);
});
it('automatically shows all won vouchers alongside banked diamonds without converting or duplicating them', async () => {
  await db.exec(`INSERT INTO game_prizes(user_id,game,diamonds,source_key) VALUES('${player}','lucky-wheel',572,'wheel');
    INSERT INTO game_prizes(user_id,game,diamonds,prize_label) VALUES('${player}','russian-draughts',450,'Voucher săptămânal'),('${player}','piano-tiles',6000,'Voucher');
    INSERT INTO activity_claims(user_id,ff_uid,status) VALUES('${player}','10001','pending');`);
  await db.query("SELECT set_config('app.user',$1,false)", [player]);
  for (let read = 0; read < 2; read++) {
    await db.query('SELECT wallet_bank_all()');
    const summary = (await db.query<{ s: { balance: number; totalWon: number; vouchers: { game: string; prize_label: string }[] } }>('SELECT wallet_summary() AS s')).rows[0]?.s;
    expect(summary).toMatchObject({ balance: 682, totalWon: 682 });
    expect(summary?.vouchers).toHaveLength(2);
    expect(summary?.vouchers).toEqual(expect.arrayContaining([
      expect.objectContaining({ game: 'russian-draughts', prize_label: 'Voucher săptămânal' }),
      expect.objectContaining({ game: 'piano-tiles', prize_label: 'Voucher' }),
    ]));
  }
  expect((await db.query<{ n: number }>('SELECT count(*)::int AS n FROM prize_wallet_ledger WHERE user_id=$1', [player])).rows[0]?.n).toBe(2);
});
it('shows the administrator a clean player: balance, total won and what is still to send', async () => {
  await db.exec(`INSERT INTO game_prizes(user_id,game,diamonds,source_key) VALUES('${player}','lucky-wheel',572,'w1');`);
  await db.query("SELECT set_config('app.user',$1,false)", [player]);
  await db.query('SELECT wallet_withdraw(500,$1,$2)', ['10001', crypto.randomUUID()]);
  const a = await audit('10001');
  expect(a).toMatchObject({ balance: 72, totalWon: 572, credited: 572, toSend: 500, sent: 0, issues: [] });
  expect(a?.prizes[0]).toMatchObject({ game: 'lucky-wheel', diamonds: 572, banked: true });
});
it('reports a win that did not reach the wallet and a balance that disagrees with the history', async () => {
  await db.exec(`INSERT INTO game_prizes(user_id,game,diamonds,source_key) VALUES('${blocked}','lucky-wheel',110,'w5');
    INSERT INTO game_prizes(user_id,game,diamonds,source_key) VALUES('${player}','lucky-wheel',572,'w1');`);
  await db.exec(`UPDATE prize_wallets SET balance=balance+100 WHERE user_id='${player}';`);
  const lost = await audit('10004');
  expect(lost?.issues).toContainEqual({ code: 'not_banked', count: 1, amount: 110 });
  expect(lost?.issues.map(i => i.code)).toContain('banned');
  expect((await audit('10001'))?.issues).toEqual([{ code: 'balance_mismatch', count: 1, amount: 100 }]);
  expect(isWalletError('balance_mismatch')).toBe(true);
  expect(isWalletError('banned')).toBe(false);
});
it('repairs a missed win once, only for the administrator', async () => {
  await db.exec(`INSERT INTO game_prizes(user_id,game,diamonds,source_key) VALUES('${blocked}','lucky-wheel',110,'w5');`);
  await db.exec(`UPDATE profiles SET banned=false WHERE id='${blocked}';`);
  await expect(db.query('SELECT admin_wallet_repair($1,$2)', [player, blocked])).rejects.toThrow('Forbidden');
  expect((await db.query<{ n: number }>('SELECT admin_wallet_repair($1,$2) AS n', [admin, blocked])).rows[0]?.n).toBe(110);
  expect((await db.query<{ n: number }>('SELECT admin_wallet_repair($1,$2) AS n', [admin, blocked])).rows[0]?.n).toBe(0);
  expect(await balance(blocked)).toBe(110);
});
it('refuses the check to anyone but the administrator and returns nothing for an unknown ID', async () => {
  await expect(audit('10001', player)).rejects.toThrow('Forbidden');
  expect(await audit('99999')).toBeNull();
});
