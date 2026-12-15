import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

const db = new PGlite();
const player = '11111111-1111-4111-8111-111111111111', admin = '33333333-3333-4333-8333-333333333333';
const sql = (name: string) => readFileSync(`drizzle/migrations/${name}.sql`, 'utf8');
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('app.user',true),'')::uuid$$;
    CREATE TABLE profiles(id uuid PRIMARY KEY,banned boolean DEFAULT false,avatar_url text);
    CREATE TABLE user_roles(user_id uuid,role text);
    CREATE FUNCTION has_role(_user_id uuid,_role text) RETURNS boolean LANGUAGE sql AS $$SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role)$$;
    CREATE TABLE prize_wallets(user_id uuid PRIMARY KEY,balance integer NOT NULL DEFAULT 0 CHECK(balance>=0));
    CREATE TABLE prize_wallet_ledger(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,amount integer,kind text CONSTRAINT prize_wallet_ledger_kind_check CHECK(kind IN('prize','withdrawal','refund')));`);
  for (const name of ['0165_entry_daily_spin', '0167_entry_spin_planned_outcome', '0168_entry_spin_badges', '0170_entry_spin_gift_queue', '0171_ticket_cube', '0173_reaction_training', '0174_entry_gifts_for_admin_preview', '0177_entry_replay_for_everyone']) await db.exec(sql(name));
  // Only the two wardrobe-wheel tables the replay touches; the wheel itself is covered in outfit-spin-database.test.ts.
  await db.exec(`CREATE TABLE outfit_spins(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL,day date NOT NULL,kind text NOT NULL CHECK(kind IN('free','paid','gift')),turn integer NOT NULL,outcome text NOT NULL);
    CREATE UNIQUE INDEX outfit_spins_turn ON outfit_spins(user_id,day,turn) WHERE kind<>'gift';
    CREATE TABLE outfit_spin_planned(user_id uuid PRIMARY KEY,created_at timestamptz NOT NULL DEFAULT now(),garment text);`);
  await db.exec(sql('0185_entry_replay_outfit'));
});
beforeEach(async () => {
  await db.exec(`DELETE FROM entry_replays;DELETE FROM outfit_spins;DELETE FROM outfit_spin_planned;DELETE FROM prize_wallet_ledger;DELETE FROM entry_spin_planned;DELETE FROM ticket_cube_planned;DELETE FROM reaction_training_planned;DELETE FROM entry_spins;DELETE FROM ticket_cube_spins;DELETE FROM reaction_trainings;DELETE FROM ticket_wallets;DELETE FROM prize_wallets;DELETE FROM user_roles;DELETE FROM profiles;
    INSERT INTO profiles(id) VALUES('${player}'),('${admin}'); INSERT INTO user_roles VALUES('${admin}','superadmin');
    UPDATE entry_spin_settings SET enabled=true,pct_one=0,pct_five=0,pct_ten=100,pct_box=0;
    UPDATE ticket_cube_settings SET enabled=true,pct_two=0,pct_three=0,pct_four=0,pct_five=0;`);
  await as(player);
});
afterAll(() => db.close());
async function as(user: string) { await db.query("SELECT set_config('app.user',$1,false)", [user]); }
async function one<T>(query: string, args: unknown[] = []) { return (await db.query<{ r: T }>(query, args)).rows[0]!.r; }
const spin = (paid = false) => one<{ diamonds: number; balance: number }>('SELECT entry_spin_take($1) AS r', [paid]);
const cube = () => one<{ won: number; tickets: number }>('SELECT ticket_cube_take() AS r');
const train = () => one<{ coins: number }>('SELECT reaction_training_finish(0,300) AS r');
const replay = (who = admin) => one<{ spins: number; cubes: number; trainings: number; outfits: number; sentToday: number }>('SELECT admin_entry_replay($1) AS r', [who]);

it('a replay gives every player the reel, the cube and the training again and keeps what they won', async () => {
  await spin(); await cube(); await train();
  await expect(spin()).rejects.toThrow(/Already spun/);
  await expect(cube()).rejects.toThrow(/Already opened/);
  expect(await replay()).toEqual({ spins: 1, cubes: 1, trainings: 1, outfits: 0, sentToday: 1 });
  expect(await one<{ freeDone: boolean; paidDone: boolean }>('SELECT entry_spin_status() AS r')).toMatchObject({ freeDone: false, paidDone: false });
  expect(await one<{ done: boolean }>('SELECT ticket_cube_status() AS r')).toMatchObject({ done: false });
  expect(await one<{ done: boolean }>('SELECT reaction_training_status() AS r')).toEqual({ done: false });
  expect(await spin()).toMatchObject({ diamonds: 10, balance: 20 });
  expect(await cube()).toMatchObject({ won: 1, tickets: 2 });
  await expect(spin()).rejects.toThrow(/Already spun/);
});

it('the paid second spin is available again after a replay', async () => {
  await db.exec(`INSERT INTO prize_wallets VALUES('${player}',300)`);
  await spin(); await spin(true);
  await expect(spin(true)).rejects.toThrow(/Free spin first|Already spun/);
  await replay();
  await spin();
  expect((await spin(true)).balance).toBe(300 + 10 - 100 + 10 + 10 - 100 + 10);
});

it('only a superadmin can replay, and a refused attempt changes nothing', async () => {
  await spin();
  await expect(replay(player)).rejects.toThrow(/Forbidden/);
  await expect(spin()).rejects.toThrow(/Already spun/);
  expect((await db.query('SELECT 1 FROM entry_replays')).rows).toHaveLength(0);
});

it('the administrator who replays gets one prepared turn of each screen, not doubled by a second replay', async () => {
  await replay(); await replay();
  await as(admin);
  expect(await one<Record<string, boolean>>('SELECT entry_gifts_waiting() AS r')).toEqual({ spin: true, cube: true, training: true });
  expect((await db.query('SELECT 1 FROM entry_spin_planned')).rows).toHaveLength(1);
  expect((await db.query('SELECT 1 FROM ticket_cube_planned')).rows).toHaveLength(1);
});

it('a replay also restarts today\'s wardrobe wheel turns, keeps their outcomes and prepares one for the administrator', async () => {
  const today = "(now() AT TIME ZONE 'Europe/Chisinau')::date";
  await db.exec(`INSERT INTO outfit_spins(user_id,day,kind,turn,outcome) VALUES('${player}',${today},'free',1,'hat'),('${player}',${today},'paid',2,'c15'),('${player}',${today}-1,'free',1,'scarf')`);
  expect((await replay()).outfits).toBe(1);
  const rows = (await db.query<{ kind: string; outcome: string }>(`SELECT kind,outcome FROM outfit_spins WHERE user_id='${player}' ORDER BY day,turn`)).rows;
  expect(rows).toEqual([{ kind: 'free', outcome: 'scarf' }, { kind: 'gift', outcome: 'hat' }, { kind: 'gift', outcome: 'c15' }]);
  await replay();
  expect((await db.query(`SELECT 1 FROM outfit_spin_planned WHERE user_id='${admin}'`)).rows).toHaveLength(1);
});
