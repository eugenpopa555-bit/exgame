/** The pictures of EX PUZZLE. They are decoration only: the rules and the prize never depend on which picture is shown. */
import p0 from '@/assets/puzzle/puzzle-violet.webp.asset.json';
import p1 from '@/assets/puzzle/puzzle-ice.webp.asset.json';
import p2 from '@/assets/puzzle/puzzle-fire.webp.asset.json';
import p3 from '@/assets/puzzle/puzzle-neon.webp.asset.json';
import p4 from '@/assets/puzzle/puzzle-forest.webp.asset.json';
import p5 from '@/assets/puzzle/puzzle-desert.webp.asset.json';
import p6 from '@/assets/puzzle/puzzle-ocean.webp.asset.json';
import p7 from '@/assets/puzzle/puzzle-samurai.webp.asset.json';
import p8 from '@/assets/puzzle/puzzle-astronaut.webp.asset.json';
import p9 from '@/assets/puzzle/puzzle-masquerade.webp.asset.json';
import p10 from '@/assets/puzzle/puzzle-dragon.webp.asset.json';
import p11 from '@/assets/puzzle/puzzle-butterfly.webp.asset.json';
import p12 from '@/assets/puzzle/puzzle-vampire.webp.asset.json';
import p13 from '@/assets/puzzle/puzzle-african.webp.asset.json';
import p14 from '@/assets/puzzle/puzzle-arctic.webp.asset.json';
import p15 from '@/assets/puzzle/puzzle-pirate.webp.asset.json';
import p16 from '@/assets/puzzle/puzzle-gamer.webp.asset.json';
import p17 from '@/assets/puzzle/puzzle-fairy.webp.asset.json';
import p18 from '@/assets/puzzle/puzzle-egypt.webp.asset.json';
import p19 from '@/assets/puzzle/puzzle-racer.webp.asset.json';
import p20 from '@/assets/puzzle/puzzle-autumn.webp.asset.json';
import p21 from '@/assets/puzzle/puzzle-angel.webp.asset.json';
import p22 from '@/assets/puzzle/puzzle-india.webp.asset.json';
import p23 from '@/assets/puzzle/puzzle-android.webp.asset.json';
export const PUZZLE_PICTURES: readonly string[] = [p0.url, p1.url, p2.url, p3.url, p4.url, p5.url, p6.url, p7.url, p8.url, p9.url, p10.url, p11.url, p12.url, p13.url, p14.url, p15.url, p16.url, p17.url, p18.url, p19.url, p20.url, p21.url, p22.url, p23.url];

const KEY = 'exg:puzzle-queue';
function readQueue(): number[] {
  const n = PUZZLE_PICTURES.length;
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? 'null');
    if (Array.isArray(saved) && saved.length === n && new Set(saved).size === n && saved.every((v) => Number.isInteger(v) && v >= 0 && v < n)) return saved as number[];
  } catch { /* storage is optional */ }
  const fresh = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = fresh[i] ?? 0; fresh[i] = fresh[j] ?? 0; fresh[j] = t; }
  try { window.localStorage.setItem(KEY, JSON.stringify(fresh)); } catch { /* optional */ }
  return fresh;
}
/** The pictures of the next run, in order. Browser only. */
export function nextPuzzlePictures(count: number): string[] {
  return readQueue().slice(0, count).map((i) => PUZZLE_PICTURES[i] ?? '');
}
/** Moves the pictures of a started run to the back, so the next run shows new ones. */
export function rotatePuzzlePictures(count: number) {
  const q = readQueue();
  try { window.localStorage.setItem(KEY, JSON.stringify([...q.slice(count), ...q.slice(0, count)])); } catch { /* optional */ }
}
