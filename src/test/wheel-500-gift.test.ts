import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { expect, it } from 'vitest';

it.each([500, 579])('pays an owner-prepared %i-diamond wheel gift exactly once and keeps the amount after reload', async (amount) => {
  const db = new PGlite();
  const user = '11111111-1111-4111-8111-111111111111';
  try {
    await db.exec(`
      CREATE ROLE anon NOLOGIN;
      CREATE ROLE authenticated NOLOGIN;
      CREATE ROLE service_role NOLOGIN;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${user}'::uuid $$;
      CREATE TABLE public.profiles(id uuid PRIMARY KEY, ff_uid text, banned boolean DEFAULT false);
      INSERT INTO public.profiles(id,ff_uid) VALUES('${user}','19391581644');
      CREATE TABLE public.game_schedules(game text PRIMARY KEY);
      INSERT INTO public.game_schedules VALUES('lucky-wheel');
      CREATE TABLE public.lucky_wheel_spins(user_id uuid PRIMARY KEY, spun_at timestamptz NOT NULL, segment integer NOT NULL, diamonds integer NOT NULL);
      CREATE TABLE public.wheel_gifts(ff_uid text PRIMARY KEY, diamonds integer NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), claimed_by uuid, claimed_at timestamptz, CONSTRAINT wheel_gifts_diamonds_check CHECK (diamonds IN (110,572)));
      CREATE TABLE public.wheel_prize_slots(day date, slot integer, diamonds integer, winner_id uuid, won_at timestamptz, PRIMARY KEY(day,slot));
      CREATE TABLE public.game_prizes(user_id uuid, game text, source_key text UNIQUE, diamonds integer);
      CREATE TABLE public.audit_logs(admin_id uuid, action text, target text, details jsonb);
      CREATE FUNCTION public.game_is_open(text) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
      CREATE FUNCTION public.game_is_unlimited(text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
      CREATE FUNCTION public.game_has_real_prizes(text) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
      CREATE FUNCTION public.activity_today() RETURNS date LANGUAGE sql AS $$ SELECT current_date $$;
      CREATE FUNCTION public.has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
      CREATE FUNCTION public.record_game_prize(uuid,text,text,integer) RETURNS uuid LANGUAGE plpgsql AS $$ BEGIN
        INSERT INTO public.game_prizes VALUES($1,$2,$3,$4); RETURN $1;
      END $$;
    `);
    await db.exec(readFileSync('drizzle/migrations/0194_wheel_gift_500.sql', 'utf8'));
    await db.exec(readFileSync('drizzle/migrations/0196_wheel_gift_579.sql', 'utf8'));
    await db.query("INSERT INTO public.wheel_gifts(ff_uid,diamonds) VALUES('19391581644',$1)", [amount]);

    const spun = await db.query<{ result: { spun: boolean; diamonds: number; segment: number; prizesAvailable: boolean } }>('SELECT public.spin_reward_wheel() AS result');
    expect(spun.rows[0]?.result).toMatchObject({ spun: true, diamonds: amount, segment: 2, prizesAvailable: true });
    expect((await db.query('SELECT diamonds FROM public.game_prizes')).rows).toEqual([{ diamonds: amount }]);
    expect((await db.query('SELECT claimed_at IS NOT NULL AS claimed FROM public.wheel_gifts')).rows).toEqual([{ claimed: true }]);

    const reloaded = await db.query<{ result: { diamonds: number } }>('SELECT public.reward_wheel_status() AS result');
    expect(reloaded.rows[0]?.result.diamonds).toBe(amount);

    const repeated = await db.query<{ result: { spun: boolean } }>('SELECT public.spin_reward_wheel() AS result');
    expect(repeated.rows[0]?.result.spun).toBe(false);
    expect((await db.query('SELECT count(*)::integer AS count FROM public.game_prizes')).rows).toEqual([{ count: 1 }]);
  } finally {
    await db.close();
  }
}, 20_000);
