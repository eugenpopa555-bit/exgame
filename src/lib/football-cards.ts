import ronaldo from '@/assets/entry-spin/card-ronaldo.jpg.asset.json';
import messi from '@/assets/entry-spin/card-messi.jpg.asset.json';
import mbappe from '@/assets/entry-spin/card-mbappe.jpg.asset.json';
import neymar from '@/assets/entry-spin/card-neymar.jpg.asset.json';
import haaland from '@/assets/entry-spin/card-haaland.jpg.asset.json';
import modric from '@/assets/entry-spin/card-modric.jpg.asset.json';
import vinicius from '@/assets/entry-spin/card-vinicius.jpg.asset.json';
import salah from '@/assets/entry-spin/card-salah.jpg.asset.json';
import debruyne from '@/assets/entry-spin/card-debruyne.jpg.asset.json';
import lewandowski from '@/assets/entry-spin/card-lewandowski.jpg.asset.json';

export type FootballCard = { id: string; name: string; url: string; credit: string };
const BERLIN = 'Bryan Berlin · CC BY-SA 4.0 · Wikimedia Commons';

/** Footballer portraits a player can receive from the entry box. The ids match the database list in entry_spin_take. */
export const FOOTBALL_CARDS: FootballCard[] = [
  { id: 'ronaldo', name: 'Cristiano Ronaldo', url: ronaldo.url, credit: BERLIN },
  { id: 'messi', name: 'Lionel Messi', url: messi.url, credit: BERLIN },
  { id: 'mbappe', name: 'Kylian Mbappé', url: mbappe.url, credit: BERLIN },
  { id: 'neymar', name: 'Neymar', url: neymar.url, credit: BERLIN },
  { id: 'haaland', name: 'Erling Haaland', url: haaland.url, credit: 'Jahrenvisuals · CC BY 4.0 · Wikimedia Commons' },
  { id: 'modric', name: 'Luka Modrić', url: modric.url, credit: BERLIN },
  { id: 'vinicius', name: 'Vinícius Júnior', url: vinicius.url, credit: BERLIN },
  { id: 'salah', name: 'Mohamed Salah', url: salah.url, credit: BERLIN },
  { id: 'debruyne', name: 'Kevin De Bruyne', url: debruyne.url, credit: BERLIN },
  { id: 'lewandowski', name: 'Robert Lewandowski', url: lewandowski.url, credit: BERLIN },
];

export const FOOTBALL_PREFIX = 'football-card:';
export const footballCardPath = (id: string) => `${FOOTBALL_PREFIX}${id}`;
export function footballCard(id: string | null | undefined): FootballCard | null {
  return FOOTBALL_CARDS.find((card) => card.id === id) ?? null;
}
/** The app-owned picture for a stored footballer avatar token; ownership is enforced by the database when it is equipped. */
export function footballCardUrl(path: string | null | undefined): string | null {
  return path?.startsWith(FOOTBALL_PREFIX) ? footballCard(path.slice(FOOTBALL_PREFIX.length))?.url ?? null : null;
}
