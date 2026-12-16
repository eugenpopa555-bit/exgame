/** Rules of the daily key chest and the card album shared by the entry screen, the Album page, Admin and tests. The database decides every real outcome. */
export type Rarity = 'common' | 'rare' | 'epic' | 'legend';
export const RARITIES = ['common', 'rare', 'epic', 'legend'] as const satisfies readonly Rarity[];
export const CARDS = [
  { id: 'flame', rarity: 'common', name: ['Flăcăruia', 'Огонёк'] },
  { id: 'penguin', rarity: 'common', name: ['Pinguinul', 'Пингвин'] },
  { id: 'runner', rarity: 'common', name: ['Alergătorul', 'Бегун'] },
  { id: 'puzzle', rarity: 'common', name: ['Maestrul puzzle', 'Мастер пазлов'] },
  { id: 'coin', rarity: 'common', name: ['Cavalerul monedă', 'Рыцарь-монета'] },
  { id: 'dragon', rarity: 'rare', name: ['Dragonul', 'Дракон'] },
  { id: 'racer', rarity: 'rare', name: ['Bolidul de iarnă', 'Зимний болид'] },
  { id: 'king', rarity: 'rare', name: ['Regele damelor', 'Король шашек'] },
  { id: 'golem', rarity: 'rare', name: ['Golemul de gheață', 'Ледяной голем'] },
  { id: 'hunter', rarity: 'epic', name: ['Vânătorul neon', 'Неоновый охотник'] },
  { id: 'queen', rarity: 'epic', name: ['Regina zăpezii', 'Снежная королева'] },
  { id: 'gold', rarity: 'legend', name: ['Dragonul de aur', 'Золотой дракон'] },
] as const satisfies readonly { id: string; rarity: Rarity; name: readonly [string, string] }[];
export type CardId = (typeof CARDS)[number]['id'];
export type CardSet = Rarity | 'all';
export const RARITY_NAMES: Record<Rarity, [string, string]> = { common: ['Comune', 'Обычные'], rare: ['Rare', 'Редкие'], epic: ['Epice', 'Эпические'], legend: ['Legendară', 'Легендарная'] };
export const RARITY_ONE: Record<Rarity, [string, string]> = { common: ['Comună', 'Обычная'], rare: ['Rară', 'Редкая'], epic: ['Epică', 'Эпическая'], legend: ['Legendară', 'Легендарная'] };
/** F coins given back for a card already owned. Mirrors card_duplicate_coins. */
export const DUPLICATE_COINS: Record<Rarity, number> = { common: 5, rare: 12, epic: 30, legend: 80 };
/** F coins for a finished rarity set. Mirrors card_set_coins; the whole album pays the owner's diamonds instead. */
export const SET_COINS: Record<Rarity, number> = { common: 60, rare: 120, epic: 250, legend: 400 };
export const CHEST_PAID_MAX = 2;
export type ChestChances = { rare: number; epic: number; legend: number };

export const isCardId = (value: unknown): value is CardId => CARDS.some((card) => card.id === value);
export const cardOf = (id: CardId) => CARDS.find((card) => card.id === id) ?? CARDS[0];
export const cardsOf = (set: CardSet) => CARDS.filter((card) => set === 'all' || card.rarity === set);

/** Rarity for a roll in [0, 100): legendary, then epic, then rare; everything else is common. Mirrors card_chest_pick. */
export function pickRarity(roll: number, c: ChestChances): Rarity {
  if (roll < c.legend) return 'legend';
  if (roll < c.legend + c.epic) return 'epic';
  if (roll < c.legend + c.epic + c.rare) return 'rare';
  return 'common';
}
export function validChestChances(c: ChestChances): boolean {
  return [c.rare, c.epic, c.legend].every((value) => Number.isFinite(value) && value >= 0) && c.rare + c.epic + c.legend <= 100;
}

export type ChestStatus = { enabled: boolean; freeDone: boolean; paid: number; prices: [number, number]; coins: number; cards: Partial<Record<CardId, number>>; claimed: CardSet[]; album: { active: boolean; diamonds: number } };
export type ChestResult = { card: CardId; rarity: Rarity; duplicate: boolean; copies: number; coins: number; cost: number; balance: number; paid: number };
export type ClaimResult = { set: CardSet; coins: number; diamonds: number; balance: number };

const isSet = (value: unknown): value is CardSet => value === 'all' || RARITIES.some((rarity) => rarity === value);
const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
export function asChestStatus(value: unknown): ChestStatus | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const coins = num(v['coins']), paid = num(v['paid']), prices = v['prices'];
  if (typeof v['enabled'] !== 'boolean' || coins === null || paid === null || !Array.isArray(prices)) return null;
  const two = num(prices[0]), three = num(prices[1]);
  if (two === null || three === null) return null;
  const cards: Partial<Record<CardId, number>> = {};
  const raw = v['cards'];
  if (raw && typeof raw === 'object') for (const [id, copies] of Object.entries(raw as Record<string, unknown>)) if (isCardId(id) && typeof copies === 'number' && copies > 0) cards[id] = copies;
  const album = (v['album'] && typeof v['album'] === 'object' ? v['album'] : {}) as Record<string, unknown>;
  return {
    enabled: v['enabled'], freeDone: v['freeDone'] === true, paid, prices: [two, three], coins, cards,
    claimed: Array.isArray(v['claimed']) ? v['claimed'].filter(isSet) : [],
    album: { active: album['active'] === true, diamonds: num(album['diamonds']) ?? 0 },
  };
}
export function asChestResult(value: unknown): ChestResult | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const card = v['card'], copies = num(v['copies']), balance = num(v['balance']);
  if (!isCardId(card) || copies === null || balance === null) return null;
  return { card, rarity: cardOf(card).rarity, duplicate: v['duplicate'] === true, copies, coins: num(v['coins']) ?? 0, cost: num(v['cost']) ?? 0, balance, paid: num(v['paid']) ?? 0 };
}
export function asClaimResult(value: unknown): ClaimResult | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const set = v['set'], balance = num(v['balance']);
  if (!isSet(set) || balance === null) return null;
  return { set, coins: num(v['coins']) ?? 0, diamonds: num(v['diamonds']) ?? 0, balance };
}

/** What the next chest costs: the day's free one, then two priced in F coins, then nothing until tomorrow. */
export function nextChest(status: Pick<ChestStatus, 'enabled' | 'freeDone' | 'paid' | 'prices'>): { paid: boolean; cost: number } | null {
  if (!status.enabled) return null;
  if (!status.freeDone) return { paid: false, cost: 0 };
  if (status.paid >= CHEST_PAID_MAX) return null;
  return { paid: true, cost: status.paid === 0 ? status.prices[0] : status.prices[1] };
}
export const ownedCount = (cards: ChestStatus['cards']) => CARDS.filter((card) => (cards[card.id] ?? 0) > 0).length;
export const setComplete = (cards: ChestStatus['cards'], set: CardSet) => cardsOf(set).every((card) => (cards[card.id] ?? 0) > 0);
/** The state after an opening, so the screens update without waiting for a reread. */
export function afterOpen(status: ChestStatus, won: ChestResult): ChestStatus {
  return { ...status, freeDone: true, paid: won.paid, coins: won.balance, cards: { ...status.cards, [won.card]: won.copies } };
}

export const STRIP_LENGTH = 34, STRIP_STOP = 29;
/** The cards that roll past the pointer: display only, with the server's card at the stop and no card twice in a row. */
export function chestStrip(won: CardId, random: () => number = Math.random): CardId[] {
  const show: ChestChances = { rare: 30, epic: 14, legend: 6 };
  const strip: CardId[] = [];
  for (let i = 0; i < STRIP_LENGTH; i += 1) {
    if (i === STRIP_STOP) { strip.push(won); continue; }
    const pool = cardsOf(pickRarity(random() * 100, show));
    let pick: CardId = pool[Math.floor(random() * pool.length)]?.id ?? 'flame';
    const next = i + 1 === STRIP_STOP ? won : null;
    for (let tries = 0; tries < 12 && (pick === strip[i - 1] || pick === next); tries += 1) pick = CARDS[Math.floor(random() * CARDS.length)]?.id ?? 'flame';
    strip.push(pick);
  }
  return strip;
}
