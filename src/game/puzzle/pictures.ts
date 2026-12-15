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
import p24 from '@/assets/puzzle/puzzle-bmw-blue.webp.asset.json';
import p25 from '@/assets/puzzle/puzzle-bmw-night.webp.asset.json';
import p26 from '@/assets/puzzle/puzzle-mercedes-silver.webp.asset.json';
import p27 from '@/assets/puzzle/puzzle-mercedes-g.webp.asset.json';
import p28 from '@/assets/puzzle/puzzle-supercar-red.webp.asset.json';
import p29 from '@/assets/puzzle/puzzle-drift-orange.webp.asset.json';
import p30 from '@/assets/puzzle/puzzle-classic-cabrio.webp.asset.json';
import p31 from '@/assets/puzzle/puzzle-offroad-jungle.webp.asset.json';
import p32 from '@/assets/puzzle/puzzle-superbike.webp.asset.json';
import p33 from '@/assets/puzzle/puzzle-forest-autumn.webp.asset.json';
import p34 from '@/assets/puzzle/puzzle-forest-lake.webp.asset.json';
import p35 from '@/assets/puzzle/puzzle-waterfall.webp.asset.json';
import p36 from '@/assets/puzzle/puzzle-winter-deer.webp.asset.json';
import p37 from '@/assets/puzzle/puzzle-wolf.webp.asset.json';
import p38 from '@/assets/puzzle/puzzle-tiger.webp.asset.json';
import p39 from '@/assets/puzzle/puzzle-city-night.webp.asset.json';
import p40 from '@/assets/puzzle/puzzle-archer.webp.asset.json';
import p41 from '@/assets/puzzle/puzzle-aurora-cabin.webp.asset.json';
import p42 from '@/assets/puzzle/puzzle-concept-tunnel.webp.asset.json';
import p43 from '@/assets/puzzle/puzzle-coral-turtle.webp.asset.json';
import p44 from '@/assets/puzzle/puzzle-coupe-italy.webp.asset.json';
import p45 from '@/assets/puzzle/puzzle-eagle-peaks.webp.asset.json';
import p46 from '@/assets/puzzle/puzzle-explorer.webp.asset.json';
import p47 from '@/assets/puzzle/puzzle-fox-snow.webp.asset.json';
import p48 from '@/assets/puzzle/puzzle-lion-sunset.webp.asset.json';
import p49 from '@/assets/puzzle/puzzle-muscle-neon.webp.asset.json';
import p50 from '@/assets/puzzle/puzzle-panda-bamboo.webp.asset.json';
import p51 from '@/assets/puzzle/puzzle-pilot.webp.asset.json';
import p52 from '@/assets/puzzle/puzzle-rally-jump.webp.asset.json';
import p53 from '@/assets/puzzle/puzzle-sakura.webp.asset.json';
import p54 from '@/assets/puzzle/puzzle-snow-mage.webp.asset.json';
import p55 from '@/assets/puzzle/puzzle-sport-snow.webp.asset.json';
import p56 from '@/assets/puzzle/puzzle-supercar-yellow.webp.asset.json';
import p57 from '@/assets/puzzle/puzzle-tropical-beach.webp.asset.json';
import p58 from '@/assets/puzzle/puzzle-viking.webp.asset.json';
import p59 from '@/assets/puzzle/puzzle-white-horse.webp.asset.json';
export const PUZZLE_PICTURES: readonly string[] = [p0.url, p1.url, p2.url, p3.url, p4.url, p5.url, p6.url, p7.url, p8.url, p9.url, p10.url, p11.url, p12.url, p13.url, p14.url, p15.url, p16.url, p17.url, p18.url, p19.url, p20.url, p21.url, p22.url, p23.url, p24.url, p25.url, p26.url, p27.url, p28.url, p29.url, p30.url, p31.url, p32.url, p33.url, p34.url, p35.url, p36.url, p37.url, p38.url, p39.url, p40.url, p41.url, p42.url, p43.url, p44.url, p45.url, p46.url, p47.url, p48.url, p49.url, p50.url, p51.url, p52.url, p53.url, p54.url, p55.url, p56.url, p57.url, p58.url, p59.url];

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
