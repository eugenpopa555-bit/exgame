import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { winCaption, winTexts, winVideoType } from '@/lib/win-video';

const db = new PGlite();
const player = '11111111-1111-4111-8111-111111111111';
const peer = '22222222-2222-4222-8222-222222222222';
const admin = '33333333-3333-4333-8333-333333333333';
const blocked = '44444444-4444-4444-8444-444444444444';
const post = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const peerPost = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

beforeAll(async () => {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('app.user',true),'')::uuid$$;
    CREATE FUNCTION public.has_role(u uuid,r text) RETURNS boolean LANGUAGE sql AS $$SELECT u='${admin}'::uuid AND r='superadmin'$$;
    CREATE TABLE public.profiles(id uuid PRIMARY KEY,banned boolean DEFAULT false,ff_status text DEFAULT 'verified',ff_uid text,ff_region text DEFAULT 'RU',ff_nickname text,ff_level integer,avatar_url text);
    CREATE TABLE public.game_prizes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,game text,diamonds integer,prize_label text,status text DEFAULT 'pending',source_key text,delivered_at timestamptz,delivered_by uuid,created_at timestamptz DEFAULT now());
    CREATE TABLE public.game_reward_orders(user_id uuid,source_id text,diamonds integer,status text DEFAULT 'pending');
    CREATE TABLE public.telegram_links(user_id uuid PRIMARY KEY,chat_id bigint UNIQUE);
    CREATE TABLE public.telegram_deliveries(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,chat_id bigint,event_key text,body_ro text,body_ru text,destination_path text,status text DEFAULT 'pending',UNIQUE(user_id,event_key));
    CREATE TABLE public.social_items(id uuid PRIMARY KEY,user_id uuid,kind text,status text DEFAULT 'draft');
  `);
  for (const file of ['0076_activity_calendar_manual_rewards', '0098_free_prize_wallet', '0104_wallet_totals_and_confirmed_withdrawal_announcements', '0105_wallet_player_winnings', '0106_activity_prize_wallet_choices', '0122_wallet_auto_bank_and_win_posts'])
    await db.exec(readFileSync(`drizzle/migrations/${file}.sql`, 'utf8'));
});
beforeEach(async () => {
  await db.exec(`DELETE FROM prize_wallet_ledger; DELETE FROM prize_withdrawals; DELETE FROM prize_wallets; DELETE FROM game_reward_orders; DELETE FROM game_prizes; DELETE FROM activity_audit; DELETE FROM activity_claims; DELETE FROM social_items; DELETE FROM profiles;
    INSERT INTO profiles(id,ff_uid,banned) VALUES('${player}','10001',false),('${peer}','10002',false),('${blocked}','10004',true);
    INSERT INTO game_prizes(user_id,game,diamonds,source_key) VALUES('${player}','lucky-wheel',572,'w1'),('${player}','diamond-racing',110,'r1'),('${peer}','lucky-wheel',1166,'w2');
    INSERT INTO activity_claims(user_id,ff_uid,status) VALUES('${player}','10001','pending');
    INSERT INTO social_items VALUES('${post}','${player}','post','published'),('${peerPost}','${peer}','post','published');`);
  await as(player);
});
afterAll(() => db.close());
async function as(id: string) { await db.query("SELECT set_config('app.user',$1,false)", [id]); }
async function sweep() { return (await db.query<{ n: number }>('SELECT wallet_bank_all() AS n')).rows[0]?.n; }
async function balance(id = player) { return (await db.query<{ balance: number }>('SELECT balance FROM prize_wallets WHERE user_id=$1', [id])).rows[0]?.balance ?? 0; }
async function withdraw() { return (await db.query<{ id: string }>('SELECT wallet_withdraw(500,$1,$2) AS id', ['10001', crypto.randomUUID()])).rows[0]!.id; }
async function link(withdrawal: string, item: string) { return (await db.query<{ ok: boolean }>('SELECT wallet_link_win_post($1,$2) AS ok', [withdrawal, item])).rows[0]?.ok; }

it('puts every won prize into the wallet at once, without a choice', async () => {
  expect(await sweep()).toBe(792);
  expect(await balance()).toBe(792);
  expect((await db.query<{ summary: { unbanked: number } }>('SELECT wallet_summary() AS summary')).rows[0]?.summary.unbanked).toBe(0);
});
it('credits each win only once when the sweep repeats', async () => {
  await sweep();
  expect(await sweep()).toBe(0);
  expect(await balance()).toBe(792);
});
it('never sweeps another player, vouchers, delivered or supplier-managed prizes', async () => {
  await db.exec(`INSERT INTO game_prizes(user_id,game,diamonds,prize_label) VALUES('${player}','russian-draughts',0,'Voucher săptămânal');
    INSERT INTO game_prizes(user_id,game,diamonds,status,source_key) VALUES('${player}','lucky-wheel',2398,'delivered','w3');
    INSERT INTO game_prizes(user_id,game,diamonds,source_key) VALUES('${player}','lucky-wheel',1166,'w4');
    INSERT INTO game_reward_orders(user_id,source_id,diamonds) VALUES('${player}','w4',1166);`);
  expect(await sweep()).toBe(792);
  expect(await balance(peer)).toBe(0);
});
it('refuses signed-out and banned callers', async () => {
  await as('');
  await expect(sweep()).rejects.toThrow('Unauthorized');
  await as(blocked);
  await expect(sweep()).rejects.toThrow('Unauthorized');
});
it('links one own published post to an own withdrawal, once', async () => {
  await sweep();
  const id = await withdraw();
  await expect(link(id, peerPost)).rejects.toThrow('Post unavailable');
  expect(await link(id, post)).toBe(true);
  expect(await link(id, peerPost)).toBe(false);
  await as(peer);
  await expect(link(id, peerPost)).rejects.toThrow('Withdrawal unavailable');
});
it('writes the win video in the language of the winner', () => {
  expect(winTexts('ru').cheer).toBe('Поздравляем!');
  expect(winTexts('ro').cheer).toBe('Felicitări!');
  expect(winCaption('Игрок', 1000, 'ru')).toBe('🏆 Игрок · выигрыш 1000 💎 в EX GAMING!');
  expect(winCaption('Eugen', 500, 'ro')).toBe('🏆 Eugen · câștig de 500 💎 la EX GAMING!');
});
it('records mp4 when the phone can and never an unsupported post type', () => {
  expect(winVideoType(() => true)?.mime).toBe('video/mp4');
  expect(winVideoType(type => type.startsWith('video/webm'))?.mime).toBe('video/webm');
  expect(winVideoType(() => false)).toBeNull();
});
