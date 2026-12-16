import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

const MIGRATIONS = ['drizzle/migrations/0179_flame_outfit_wheel.sql', 'drizzle/migrations/0180_flame_outfit_admin_diamond_limits.sql', 'drizzle/migrations/0181_flame_outfit_admin_999.sql', 'drizzle/migrations/0182_flame_pose.sql', 'drizzle/migrations/0183_outfit_planned_garment.sql', 'drizzle/migrations/0184_outfit_planned_garment_grant.sql', 'drizzle/migrations/0193_outfit_planned_110.sql'];
const db = new PGlite();
const player = '11111111-1111-4111-8111-111111111111', other = '22222222-2222-4222-8222-222222222222';
beforeAll(async () => {
  await db.exec(`CREATE ROLE authenticated;CREATE ROLE anon;CREATE ROLE service_role;CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
    CREATE TABLE profiles(id uuid PRIMARY KEY,ff_uid text,ff_status text,banned boolean DEFAULT false);
    CREATE FUNCTION has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;`);
  for (const file of ['0076_activity_calendar_manual_rewards', '0077_activity_calendar_provider_outage_resilience', '0139_activity_reward_automatic']) await db.exec(readFileSync(`drizzle/migrations/${file}.sql`, 'utf8'));
  await db.exec(`CREATE OR REPLACE FUNCTION activity_today() RETURNS date LANGUAGE sql AS $$ SELECT coalesce(nullif(current_setting('test.day',true),''),'2026-12-15')::date $$;
    CREATE TABLE prize_wallets(user_id uuid PRIMARY KEY,balance integer NOT NULL DEFAULT 0 CHECK(balance>=0));
    CREATE TABLE prize_wallet_ledger(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,amount integer,kind text);
    CREATE TABLE coin_wallets(user_id uuid PRIMARY KEY,balance integer NOT NULL DEFAULT 0,updated_at timestamptz DEFAULT now());
    CREATE TABLE coin_ledger(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,amount integer,kind text,room_id uuid);
    CREATE FUNCTION coin_move(_user uuid,_amount integer,_kind text,_room uuid) RETURNS integer LANGUAGE plpgsql AS $$ DECLARE b integer; BEGIN
      INSERT INTO public.coin_wallets(user_id,balance) VALUES(_user,0) ON CONFLICT DO NOTHING;
      UPDATE public.coin_wallets SET balance=balance+_amount WHERE user_id=_user RETURNING balance INTO b;
      INSERT INTO public.coin_ledger(user_id,amount,kind,room_id) VALUES(_user,_amount,_kind,_room); RETURN b; END $$;
    CREATE TABLE entry_spin_planned(user_id uuid);CREATE TABLE ticket_cube_planned(user_id uuid);CREATE TABLE reaction_training_planned(user_id uuid);
    CREATE FUNCTION entry_gifts_waiting() RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;`);
  for (const migration of MIGRATIONS) await db.exec(readFileSync(migration, 'utf8'));
});
beforeEach(async () => {
  await db.exec(`TRUNCATE activity_audit,activity_claims,activity_days,activity_presence,prize_wallets,prize_wallet_ledger,coin_wallets,coin_ledger,outfit_spins,outfit_spin_planned,flame_wardrobes,flame_cycles,profiles;
    INSERT INTO profiles(id,ff_uid,ff_status) VALUES('${player}','12345678','verified'),('${other}','87654321','verified');
    UPDATE outfit_spin_settings SET enabled=true,pct_clothes=0,pct_d110=0,pct_d572=0,pct_d999=0,cost_second=10,cost_third=100,d110_enabled=false,d572_enabled=false,d999_enabled=false,d110_stock=0,d572_stock=0,d999_stock=0;
    SELECT set_config('test.day','2026-12-15',false);`);
  await as(player);
});
afterAll(() => db.close());
async function as(user: string) { await db.query("SELECT set_config('test.uid',$1,false)", [user]); }
type Take = { outcome: string; diamonds: number; coins: number; item: string | null; cost: number; balance: number; paid: number; owned: string[] };
async function take(paid = false) { return (await db.query<{ r: Take }>('SELECT outfit_spin_take($1) AS r', [paid])).rows[0]!.r; }
async function status() { return (await db.query<{ r: { freeDone: boolean; paid: number; balance: number; owned: string[]; worn: string[] } }>('SELECT outfit_spin_status() AS r')).rows[0]!.r; }
async function wear(items: string[]) { return (await db.query<{ r: { worn: string[]; reset: boolean } }>('SELECT flame_outfit_wear($1) AS r', [items])).rows[0]!.r; }
async function wallet(user = player) { return (await db.query<{ balance: number }>('SELECT balance FROM prize_wallets WHERE user_id=$1', [user])).rows[0]?.balance ?? 0; }
async function activeDays(from: string, count: number) {
  await db.query(`INSERT INTO activity_days(user_id,day,seconds) SELECT $1,$2::date+i,300 FROM generate_series(0,$3-1) i ON CONFLICT(user_id,day) DO UPDATE SET seconds=300`, [player, from, count]);
}
async function streak() { return (await db.query<{ n: number }>('SELECT activity_streak($1) AS n', [player])).rows[0]!.n; }
/** A presence tick as the app sends it; no time passes between ticks, so it only evaluates rewards. */
async function tick() { await db.query('SELECT activity_tick()'); }

it('the first spin of the day is free and cannot be repeated for free', async () => {
  const won = await take();
  expect(won.cost).toBe(0);
  expect(won.outcome).toMatch(/^c(5|10|15|20|30|50)$/);
  await expect(take()).rejects.toThrow(/Already spun/);
  expect((await status()).freeDone).toBe(true);
});

it('the second spin costs 10 diamonds, the third 100, and there is no fourth', async () => {
  await db.exec(`INSERT INTO prize_wallets(user_id,balance) VALUES('${player}',150)`);
  await expect(take(true)).rejects.toThrow(/Free spin first/);
  await take();
  expect((await take(true)).cost).toBe(10);
  expect(await wallet()).toBe(140);
  expect((await take(true)).cost).toBe(100);
  expect(await wallet()).toBe(40);
  await expect(take(true)).rejects.toThrow(/No more spins/);
  expect((await db.query('SELECT amount,kind FROM prize_wallet_ledger ORDER BY amount DESC')).rows).toEqual([{ amount: -10, kind: 'entry_spin_cost' }, { amount: -100, kind: 'entry_spin_cost' }]);
});

it('a paid spin without enough diamonds is refused and nothing is taken', async () => {
  await db.exec(`INSERT INTO prize_wallets(user_id,balance) VALUES('${player}',9)`);
  await take();
  await expect(take(true)).rejects.toThrow(/Insufficient balance/);
  expect(await wallet()).toBe(9);
});

it('a new day gives a new free spin and resets the paid prices', async () => {
  await take();
  await db.exec('UPDATE outfit_spins SET day=day-1');
  expect((await status()).freeDone).toBe(false);
  expect((await take()).cost).toBe(0);
});

it('999 pays only when activated and stocked, then stops at the exact limit', async () => {
  await db.exec('UPDATE outfit_spin_settings SET pct_d999=100,d999_stock=2');
  expect((await take()).diamonds).toBe(0);
  await db.exec('DELETE FROM outfit_spins; UPDATE outfit_spin_settings SET d999_enabled=true');
  expect((await take()).diamonds).toBe(999);
  await db.exec('DELETE FROM outfit_spins');
  expect((await take()).diamonds).toBe(999);
  await db.exec('DELETE FROM outfit_spins');
  expect((await take()).diamonds).toBe(0);
  expect(await wallet()).toBe(1998);
  expect((await db.query('SELECT d999_stock FROM outfit_spin_settings WHERE id=1')).rows[0]).toEqual({ d999_stock: 0 });
  await expect(db.exec(`INSERT INTO outfit_spins(user_id,day,kind,turn,outcome,diamonds) VALUES('${other}','2026-12-15','free',1,'d999',1000)`)).rejects.toThrow();
});

it('diamonds never drop while switched off or without owner-supplied prizes', async () => {
  await db.exec('UPDATE outfit_spin_settings SET pct_d572=50,pct_d110=50,d110_stock=10,d572_stock=10');
  expect((await take()).diamonds).toBe(0);
  expect(await wallet()).toBe(0);
  expect((await db.query('SELECT d110_stock,d572_stock FROM outfit_spin_settings WHERE id=1')).rows[0]).toEqual({ d110_stock: 10, d572_stock: 10 });
  await db.exec('DELETE FROM outfit_spins; UPDATE outfit_spin_settings SET d110_enabled=true,d110_stock=0,pct_d110=100,pct_d572=0');
  expect((await take()).diamonds).toBe(0);
  expect(await wallet()).toBe(0);
});

it('each active diamond tier stops automatically after its exact remaining count', async () => {
  await db.exec('UPDATE outfit_spin_settings SET pct_d110=100,d110_enabled=true,d110_stock=2');
  const at110: number[] = [];
  for (let i = 0; i < 3; i++) { await db.exec('DELETE FROM outfit_spins'); at110.push((await take()).diamonds); }
  expect(at110).toEqual([110, 110, 0]);
  expect((await db.query('SELECT d110_stock FROM outfit_spin_settings WHERE id=1')).rows[0]).toEqual({ d110_stock: 0 });
  await db.exec('DELETE FROM outfit_spins; UPDATE outfit_spin_settings SET pct_d110=0,d110_enabled=false,pct_d572=100,d572_enabled=true,d572_stock=1');
  expect((await take()).diamonds).toBe(572);
  await db.exec('DELETE FROM outfit_spins');
  expect((await take()).diamonds).toBe(0);
  expect((await db.query('SELECT d572_stock FROM outfit_spin_settings WHERE id=1')).rows[0]).toEqual({ d572_stock: 0 });
});

it('110 and 572 diamonds go into the wallet', async () => {
  await db.exec('UPDATE outfit_spin_settings SET pct_d110=100,d110_enabled=true,d110_stock=1');
  expect((await take()).diamonds).toBe(110);
  expect(await wallet()).toBe(110);
  expect((await db.query('SELECT amount,kind FROM prize_wallet_ledger')).rows).toEqual([{ amount: 110, kind: 'outfit_spin' }]);
});

it('each garment drops separately, never twice; a full wardrobe pays coins', async () => {
  await db.exec('UPDATE outfit_spin_settings SET pct_clothes=100');
  const items: string[] = [];
  for (let i = 0; i < 4; i++) { await db.exec('DELETE FROM outfit_spins'); items.push((await take()).item ?? ''); }
  expect([...items].sort()).toEqual(['gloves', 'hat', 'scarf', 'slippers']);
  await db.exec('DELETE FROM outfit_spins');
  const extra = await take();
  expect(extra).toMatchObject({ item: null, outcome: 'c50', coins: 50 });
  expect((await db.query<{ balance: number }>('SELECT balance FROM coin_wallets')).rows[0]!.balance).toBe(50);
});

it('only owned garments can be worn', async () => {
  await expect(wear(['hat'])).rejects.toThrow(/Not owned/);
  await db.exec(`INSERT INTO flame_wardrobes(user_id,owned) VALUES('${player}','{hat,scarf}'),('${other}','{gloves}')`);
  await expect(wear(['gloves'])).rejects.toThrow(/Not owned/);
  expect((await wear(['hat', 'hat', 'scarf'])).worn.sort()).toEqual(['hat', 'scarf']);
  expect((await status()).worn.sort()).toEqual(['hat', 'scarf']);
});

it('equipping restarts the flame once for a rewarded player, and seven new days pay 110 exactly once', async () => {
  await db.exec(`INSERT INTO flame_wardrobes(user_id,owned) VALUES('${player}','{hat,scarf}')`);
  await activeDays('2026-12-09', 7);
  await tick();
  expect((await db.query('SELECT 1 FROM activity_claims')).rows).toHaveLength(1);
  expect(await streak()).toBe(7);

  expect((await wear(['hat'])).reset).toBe(true);
  // Today was already active, so it is day one of the new count.
  expect(await streak()).toBe(1);
  // Another garment or taking it off and on again does not restart the flame.
  expect((await wear(['hat', 'scarf'])).reset).toBe(false);
  expect((await wear([])).reset).toBe(false);
  expect((await wear(['scarf'])).reset).toBe(false);

  await db.query("SELECT set_config('test.day','2026-12-21',false)");
  await activeDays('2026-12-15', 7);
  expect(await streak()).toBe(7);
  await tick(); await tick();
  expect(await wallet()).toBe(110);
  expect((await db.query('SELECT amount,kind FROM prize_wallet_ledger')).rows).toEqual([{ amount: 110, kind: 'flame_cycle' }]);
  expect((await db.query('SELECT 1 FROM activity_claims')).rows).toHaveLength(1);
});

it('a player who has not earned the flame reward yet keeps the streak when equipping', async () => {
  await db.exec(`INSERT INTO flame_wardrobes(user_id,owned) VALUES('${player}','{hat}')`);
  await activeDays('2026-12-11', 5);
  expect((await wear(['hat'])).reset).toBe(false);
  expect(await streak()).toBe(5);
});

it('an owner-prepared one-off works once, even after today\'s free spin', async () => {
  await take();
  await db.exec(`INSERT INTO outfit_spin_planned(user_id) VALUES('${player}')`);
  expect((await status()).freeDone).toBe(false);
  expect((await take()).cost).toBe(0);
  await expect(take()).rejects.toThrow(/Already spun/);
});

it('a banned or signed-out caller gets nothing', async () => {
  await db.exec(`UPDATE profiles SET banned=true WHERE id='${player}'`);
  await expect(take()).rejects.toThrow(/Unauthorized/);
  await as('');
  await expect(wear([])).rejects.toThrow(/Unauthorized/);
});

it('the dressed flame greets by default and keeps only a known pose chosen by its owner', async () => {
  await db.exec(`INSERT INTO flame_wardrobes(user_id,owned,worn) VALUES('${player}','{hat}','{hat}')`);
  const pose = async () => (await db.query<{ r: { pose: string } }>('SELECT outfit_spin_status() AS r')).rows[0]!.r.pose;
  expect(await pose()).toBe('hello');
  await db.query("SELECT flame_pose_set('diamond')");
  expect(await pose()).toBe('diamond');
  await expect(db.query("SELECT flame_pose_set('dance')")).rejects.toThrow(/Unknown pose/);
  await as(other);
  await expect(db.query("SELECT flame_pose_set('hips')")).rejects.toThrow(/No wardrobe/);
  await as(player);
  expect(await pose()).toBe('diamond');
});

it('a prepared spin shows its named garment only while the player does not own it', async () => {
  await db.exec(`UPDATE outfit_spin_settings SET pct_clothes = 0 WHERE id = 1`);
  await db.exec(`INSERT INTO outfit_spin_planned(user_id, garment) VALUES('${player}','hat')`);
  const spin = async () => (await db.query<{ r: { outcome: string; item: string | null } }>('SELECT outfit_spin_take(false) AS r')).rows[0]!.r;
  expect(await spin()).toMatchObject({ outcome: 'hat', item: 'hat' });
  expect((await db.query<{ r: { owned: string[] } }>('SELECT outfit_spin_status() AS r')).rows[0]!.r.owned).toEqual(['hat']);
  await db.exec(`INSERT INTO outfit_spin_planned(user_id, garment) VALUES('${player}','hat')`);
  expect((await spin()).item).toBeNull();
  expect((await db.query<{ r: { owned: string[] } }>('SELECT outfit_spin_status() AS r')).rows[0]!.r.owned).toEqual(['hat']);
});

it('an owner-prepared 110 gift pays once without enabling public diamond prizes', async () => {
  await take();
  await db.exec(`INSERT INTO outfit_spin_planned(user_id, diamonds) VALUES('${player}',110)`);
  expect((await status()).freeDone).toBe(false);
  expect(await take()).toMatchObject({ outcome: 'd110', diamonds: 110, cost: 0, balance: 110 });
  expect(await wallet()).toBe(110);
  expect((await db.query('SELECT d110_enabled,d110_stock FROM outfit_spin_settings WHERE id=1')).rows[0]).toEqual({ d110_enabled: false, d110_stock: 0 });
  expect((await db.query('SELECT amount,kind FROM prize_wallet_ledger')).rows).toEqual([{ amount: 110, kind: 'outfit_spin' }]);
  await expect(take()).rejects.toThrow(/Already spun/);
  await expect(db.exec(`INSERT INTO outfit_spin_planned(user_id, diamonds) VALUES('${player}',572)`)).rejects.toThrow();
});
