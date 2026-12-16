import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { CARDS, DUPLICATE_COINS, SET_COINS, STRIP_LENGTH, STRIP_STOP, asChestStatus, chestStrip, nextChest, pickRarity, setComplete, validChestChances } from '@/lib/card-chest';

const sql = readFileSync('db/card_chest.sql', 'utf8');
const A = '11111111-1111-4111-8111-111111111111';

it('picks legendary, then epic, then rare, and common for the rest', () => {
  const c = { rare: 22, epic: 7, legend: 1 };
  expect([0.5, 1, 7.9, 8, 29.9, 30, 99].map((roll) => pickRarity(roll, c))).toEqual(['legend', 'epic', 'epic', 'rare', 'rare', 'common', 'common']);
  expect(validChestChances({ rare: 60, epic: 30, legend: 11 })).toBe(false);
});
it('offers one free chest, then two priced in coins, then nothing until tomorrow', () => {
  const base = { enabled: true, prices: [40, 100] as [number, number] };
  expect(nextChest({ ...base, freeDone: false, paid: 0 })).toEqual({ paid: false, cost: 0 });
  expect(nextChest({ ...base, freeDone: true, paid: 0 })).toEqual({ paid: true, cost: 40 });
  expect(nextChest({ ...base, freeDone: true, paid: 1 })).toEqual({ paid: true, cost: 100 });
  expect(nextChest({ ...base, freeDone: true, paid: 2 })).toBeNull();
  expect(nextChest({ ...base, enabled: false, freeDone: false, paid: 0 })).toBeNull();
});
it('rolls the strip to the server card without a card twice in a row', () => {
  for (const card of CARDS) {
    const strip = chestStrip(card.id);
    expect(strip).toHaveLength(STRIP_LENGTH);
    expect(strip[STRIP_STOP]).toBe(card.id);
    strip.forEach((id, i) => { if (i > 0) expect(id).not.toBe(strip[i - 1]); });
  }
});
it('reads only known cards from a status and knows a finished set', () => {
  const status = asChestStatus({ enabled: true, freeDone: true, paid: 1, prices: [40, 100], coins: 7, cards: { hunter: 1, queen: 2, hacked: 9 }, claimed: ['epic', 'x'], album: { active: true, diamonds: 110 } });
  expect(status?.cards).toEqual({ hunter: 1, queen: 2 });
  expect(status?.claimed).toEqual(['epic']);
  expect(setComplete(status?.cards ?? {}, 'epic')).toBe(true);
  expect(setComplete(status?.cards ?? {}, 'all')).toBe(false);
});
it('keeps the catalogue and the coin amounts equal to the database rules', () => {
  for (const card of CARDS) expect(sql).toContain(`('${card.id}','${card.rarity}',`);
  expect(sql).toContain(`WHEN 'legend' THEN ${DUPLICATE_COINS.legend} WHEN 'epic' THEN ${DUPLICATE_COINS.epic} WHEN 'rare' THEN ${DUPLICATE_COINS.rare} ELSE ${DUPLICATE_COINS.common}`);
  expect(sql).toContain(`WHEN 'legend' THEN ${SET_COINS.legend} WHEN 'epic' THEN ${SET_COINS.epic} WHEN 'rare' THEN ${SET_COINS.rare} WHEN 'common' THEN ${SET_COINS.common}`);
});

it('the database gives one free chest a day, charges coins for two more, refunds duplicates and pays the album diamonds only while the owner allows', async () => {
  const db = new PGlite();
  await db.exec(`
   CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
   CREATE SCHEMA auth; CREATE TABLE auth.session(id uuid);
   CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT id FROM auth.session LIMIT 1 $$;
   CREATE TABLE public.profiles(id uuid PRIMARY KEY, banned boolean NOT NULL DEFAULT false);
   CREATE TABLE public.coin_wallets(user_id uuid PRIMARY KEY, balance integer NOT NULL DEFAULT 0, updated_at timestamptz DEFAULT now());
   CREATE TABLE public.coin_ledger(user_id uuid, amount integer, kind text, room_id uuid, CONSTRAINT coin_ledger_kind_check CHECK (true));
   CREATE FUNCTION public.coin_move(_user uuid, _amount integer, _kind text, _room uuid) RETURNS integer LANGUAGE plpgsql AS $$ DECLARE b integer; BEGIN
    INSERT INTO public.coin_wallets(user_id, balance) VALUES (_user, 0) ON CONFLICT (user_id) DO NOTHING;
    UPDATE public.coin_wallets SET balance = balance + _amount WHERE user_id = _user AND balance + _amount >= 0 RETURNING balance INTO b;
    IF b IS NULL THEN RAISE EXCEPTION 'Not enough coins'; END IF;
    INSERT INTO public.coin_ledger(user_id, amount, kind, room_id) VALUES (_user, _amount, _kind, _room); RETURN b; END $$;
   CREATE TABLE public.prize_wallets(user_id uuid PRIMARY KEY, balance integer NOT NULL DEFAULT 0);
   CREATE TABLE public.prize_wallet_ledger(user_id uuid, amount integer, kind text, CONSTRAINT prize_wallet_ledger_kind_check CHECK (true));
   CREATE TABLE public.entry_replays(admin_id uuid, day date, spins integer, cubes integer, trainings integer, outfits integer);
   INSERT INTO public.profiles(id) VALUES ('${A}'); INSERT INTO auth.session VALUES ('${A}');
  `);
  await db.exec(sql.slice(0, sql.indexOf('CREATE OR REPLACE FUNCTION public.admin_entry_replay')));
  const one = async <T,>(query: string) => (await db.query<{ r: T }>(query)).rows[0]?.r as T;
  type Open = { card: string; duplicate: boolean; coins: number; cost: number; balance: number; paid: number };

  const first = await one<Open>(`SELECT public.card_chest_open(false) AS r`);
  expect(CARDS.some((card) => card.id === first.card)).toBe(true);
  expect(first).toMatchObject({ duplicate: false, coins: 0, cost: 0, balance: 0 });
  await expect(db.query(`SELECT public.card_chest_open(false)`)).rejects.toThrow(/Already opened/);
  await expect(db.query(`SELECT public.card_chest_open(true)`)).rejects.toThrow(/Not enough coins/);

  // Only legendary drops from here on: the second gold card is a duplicate and gives its coins back.
  await db.exec(`UPDATE public.card_chest_settings SET pct_legend = 100, pct_rare = 0, pct_epic = 0; INSERT INTO public.coin_wallets(user_id, balance) VALUES ('${A}', 200);`);
  const second = await one<Open>(`SELECT public.card_chest_open(true) AS r`);
  expect(second).toMatchObject({ card: 'gold', cost: 40, paid: 1 });
  const third = await one<Open>(`SELECT public.card_chest_open(true) AS r`);
  expect(third).toMatchObject({ card: 'gold', duplicate: true, coins: DUPLICATE_COINS.legend, cost: 100, paid: 2 });
  expect(third.balance).toBe(second.balance - 100 + DUPLICATE_COINS.legend);
  await expect(db.query(`SELECT public.card_chest_open(true)`)).rejects.toThrow(/No more chests/);

  const legend = await one<{ coins: number; diamonds: number }>(`SELECT public.card_set_claim('legend') AS r`);
  expect(legend).toMatchObject({ coins: SET_COINS.legend, diamonds: 0 });
  await expect(db.query(`SELECT public.card_set_claim('legend')`)).rejects.toThrow(/Already claimed/);
  await expect(db.query(`SELECT public.card_set_claim('epic')`)).rejects.toThrow(/Set not complete/);

  // The whole album: refused while the owner's prize is off or used up, then paid exactly once and counted down.
  await db.exec(`INSERT INTO public.player_cards(user_id, card) SELECT '${A}', card FROM public.card_catalog ON CONFLICT DO NOTHING`);
  await expect(db.query(`SELECT public.card_set_claim('all')`)).rejects.toThrow(/Prize not active/);
  await db.exec(`UPDATE public.card_chest_settings SET album_enabled = true, album_diamonds = 310`);
  await expect(db.query(`SELECT public.card_set_claim('all')`)).rejects.toThrow(/Prize not active/);
  await db.exec(`UPDATE public.card_chest_settings SET album_stock = 1`);
  expect(await one<{ diamonds: number }>(`SELECT public.card_set_claim('all') AS r`)).toMatchObject({ diamonds: 310, coins: 0 });
  await expect(db.query(`SELECT public.card_set_claim('all')`)).rejects.toThrow(/Already claimed/);
  expect((await db.query<{ balance: number }>(`SELECT balance FROM public.prize_wallets`)).rows[0]?.balance).toBe(310);
  expect((await db.query<{ n: number }>(`SELECT album_stock AS n FROM public.card_chest_settings`)).rows[0]?.n).toBe(0);
  expect((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM public.prize_wallet_ledger WHERE kind = 'card_album' AND amount = 310`)).rows[0]?.n).toBe(1);
}, 30000);
