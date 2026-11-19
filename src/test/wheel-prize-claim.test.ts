import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { expect, it } from 'vitest';

it('records a 110-diamond wheel win atomically and prevents a second spin for 24 hours', async () => {
  const db = new PGlite();
  const user = '11111111-1111-4111-8111-111111111111';
  try {
    await db.exec(`CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${user}'::uuid $$;
      CREATE TABLE profiles(id uuid PRIMARY KEY, ff_uid text, banned boolean DEFAULT false);
      INSERT INTO profiles(id,ff_uid) VALUES('${user}','123456789');
      CREATE TABLE lucky_wheel_spins(user_id uuid PRIMARY KEY, spun_at timestamptz, segment integer, diamonds integer);
      CREATE TABLE wheel_prize_slots(day date, slot integer, diamonds integer, winner_id uuid, won_at timestamptz, PRIMARY KEY(day,slot));
      CREATE TABLE game_prizes(user_id uuid, game text, source_key text UNIQUE, diamonds integer);
      CREATE FUNCTION game_is_open(text) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
      CREATE FUNCTION game_is_unlimited(text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
      CREATE FUNCTION activity_today() RETURNS date LANGUAGE sql AS $$ SELECT current_date $$;
      CREATE FUNCTION record_game_prize(uuid,text,text,integer) RETURNS uuid LANGUAGE plpgsql AS $$ BEGIN
        INSERT INTO game_prizes VALUES($1,$2,$3,$4); RETURN $1; END $$;
      INSERT INTO wheel_prize_slots VALUES(current_date,1,110,NULL,NULL);`);
    const old = readFileSync('drizzle/migrations/0078_manual_game_prizes.sql', 'utf8');
    const eveningClock = (sql: string) => sql.replace('clock_timestamp()', "'2026-11-19T20:00:00Z'::timestamptz");
    await db.exec(eveningClock(old.slice(old.indexOf('CREATE OR REPLACE FUNCTION public.spin_lucky_wheel()'), old.indexOf('CREATE OR REPLACE FUNCTION public.report_racing_prize('))));
    await expect(db.query('SELECT spin_reward_wheel()')).rejects.toThrow(/ambiguous/);
    const fix = readdirSync('drizzle/migrations').find(name => name.endsWith('_wheel_prize_slot_disambiguation.sql'));
    if (fix) await db.exec(eveningClock(readFileSync(`drizzle/migrations/${fix}`, 'utf8')));
    const result = await db.query<{ result: { spun: boolean; diamonds: number; nextAt: string; serverNow: string } }>('SELECT spin_reward_wheel() AS result');
    expect(result.rows[0]?.result).toMatchObject({ spun: true, diamonds: 110 });
    const state = result.rows[0]?.result;
    expect(state && Date.parse(state.nextAt) - Date.parse(state.serverNow)).toBe(86400000);
    expect((await db.query('SELECT diamonds FROM game_prizes')).rows).toEqual([{ diamonds: 110 }]);
    expect((await db.query('SELECT winner_id FROM wheel_prize_slots')).rows).toEqual([{ winner_id: user }]);
    expect((await db.query<{ result: { spun: boolean } }>('SELECT spin_reward_wheel() AS result')).rows[0]?.result.spun).toBe(false);
    expect((await db.query('SELECT diamonds FROM game_prizes')).rows).toHaveLength(1);
  } finally { await db.close(); }
});