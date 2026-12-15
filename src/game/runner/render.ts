import { RUNNER, type RunnerObstacle, type RunnerState } from './sim';

export const VIEW_W = RUNNER.view, VIEW_H = 300, GROUND = 252;
type Particle = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number };
export type RunnerFx = { particles: Particle[]; shake: number; flash: number };
export const createFx = (): RunnerFx => ({ particles: [], shake: 0, flash: 0 });

const hash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
type Rgb = [number, number, number];
const mix = (a: Rgb, b: Rgb, t: number) => `rgb(${Math.round(a[0] + (b[0] - a[0]) * t)},${Math.round(a[1] + (b[1] - a[1]) * t)},${Math.round(a[2] + (b[2] - a[2]) * t)})`;
const smooth = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };

// Two skies that trade places every 700 points, like the original's day and night.
const SKY_TOP: [Rgb, Rgb] = [[58, 24, 138], [5, 6, 30]], SKY_LOW: [Rgb, Rgb] = [[236, 120, 196], [38, 44, 128]];
const FAR: [Rgb, Rgb] = [[96, 44, 160], [24, 26, 84]], MID: [Rgb, Rgb] = [[62, 24, 118], [14, 14, 56]];
const SOIL: [Rgb, Rgb] = [[44, 16, 86], [9, 9, 38]], ORB: [Rgb, Rgb] = [[255, 214, 130], [224, 234, 255]];

export function nightAmount(score: number) {
  const cycle = score / 700, turn = Math.floor(cycle), f = smooth((cycle - turn) / 0.1);
  if (turn === 0) return 0;
  return turn % 2 === 1 ? f : 1 - f;
}

// 20 x 18 pixel dragon; legs are drawn separately so they can run.
const DRAGON = [
  '............hh......', '...........h#####...', '..........########..', '..........##o#####..', '..........#########.',
  '..........####bbbb#.', '..........#####.....', '..........#######...', '#........#####......', '#.......######......',
  '##....ww#######.#...', '###..www#bbb####....', '####wwww#bbb##......', '#####www#bbb#.......', '.#######bbb##.......',
  '..######bbb#........', '...#########........', '....#######.........',
];

function drawDragon(ctx: CanvasRenderingContext2D, s: RunnerState, night: number) {
  const x = RUNNER.playerX, top = GROUND - s.y - RUNNER.playerH, p = 2;
  const body = mix([139, 92, 246], [167, 139, 250], night), belly = '#ddd6fe', wing = '#38bdf8';
  const lift = s.air && s.vy > 0 ? -2 : 0;
  DRAGON.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '.') continue;
      ctx.fillStyle = ch === '#' ? body : ch === 'b' ? belly : ch === 'w' ? wing : ch === 'h' ? '#fbbf24' : s.dead ? '#fb7185' : '#ffffff';
      ctx.fillRect(x + c * p, top + r * p + (ch === 'w' ? lift : 0), p, p);
    }
  });
  ctx.fillStyle = body;
  const step = Math.floor(s.distance / 16) % 2, legTop = top + 36;
  if (s.air) { ctx.fillRect(x + 8, legTop, 6, 4); ctx.fillRect(x + 16, legTop, 6, 4); }
  else {
    ctx.fillRect(x + 8, legTop, 4, step ? 8 : 4); ctx.fillRect(x + 16, legTop, 4, step ? 4 : 8);
    ctx.fillRect(x + 8, legTop + (step ? 6 : 2), 6, 2); ctx.fillRect(x + 16, legTop + (step ? 2 : 6), 6, 2);
  }
}

function drawCrystals(ctx: CanvasRenderingContext2D, o: RunnerObstacle, id: number) {
  const each = o.w / o.n, tall = o.kind === 1;
  ctx.save();
  ctx.shadowColor = tall ? '#c084fc' : '#22d3ee'; ctx.shadowBlur = 10;
  for (let i = 0; i < o.n; i++) {
    const x0 = o.x + i * each, v = hash(id * 7 + i), h = o.h * (0.84 + 0.16 * v), apex = x0 + each * (0.42 + 0.16 * hash(id + i * 3));
    const g = ctx.createLinearGradient(0, GROUND - h, 0, GROUND);
    if (tall) { g.addColorStop(0, '#fae8ff'); g.addColorStop(0.45, '#c084fc'); g.addColorStop(1, '#6d28d9'); }
    else { g.addColorStop(0, '#ecfeff'); g.addColorStop(0.45, '#38d6ff'); g.addColorStop(1, '#2563eb'); }
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(x0 + 1, GROUND); ctx.lineTo(apex, GROUND - h); ctx.lineTo(x0 + each - 1, GROUND); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(255,255,255,.32)';
    ctx.beginPath(); ctx.moveTo(x0 + 1, GROUND); ctx.lineTo(apex, GROUND - h); ctx.lineTo(x0 + each * 0.45, GROUND); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 10;
  }
  ctx.restore();
}

function drawFlyer(ctx: CanvasRenderingContext2D, o: RunnerObstacle, time: number) {
  const cx = o.x + o.w / 2, cy = GROUND - o.y - o.h / 2, flap = Math.sin(time / 70) * 9;
  ctx.save();
  ctx.shadowColor = '#fb7185'; ctx.shadowBlur = 10; ctx.fillStyle = '#e11d48';
  ctx.beginPath(); ctx.moveTo(cx - 6, cy); ctx.lineTo(o.x, cy - flap - 3); ctx.lineTo(cx - 10, cy + 6); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(cx + 6, cy); ctx.lineTo(o.x + o.w, cy - flap - 3); ctx.lineTo(cx + 10, cy + 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fb7185';
  ctx.beginPath(); ctx.ellipse(cx, cy, 11, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0; ctx.fillStyle = '#fff'; ctx.fillRect(cx - 7, cy - 3, 4, 4);
  ctx.fillStyle = '#1e1b4b'; ctx.fillRect(cx - 7, cy - 2, 2, 2);
  ctx.restore();
}

export function burst(fx: RunnerFx, x: number, y: number, count: number, colors: string[], power: number) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, v = power * (0.4 + Math.random());
    fx.particles.push({ x, y, vx: Math.cos(a) * v, vy: -Math.abs(Math.sin(a) * v) - 0.4, life: 0, max: 22 + Math.random() * 18, color: colors[i % colors.length] ?? '#fff', size: 2 + Math.round(Math.random() * 2) });
  }
  if (fx.particles.length > 160) fx.particles.splice(0, fx.particles.length - 160);
}

/** Moves the decorative effects by one step; never touches the rules. */
export function stepFx(fx: RunnerFx, speed: number) {
  for (const p of fx.particles) { p.x += p.vx - speed * 0.5; p.y += p.vy; p.vy += 0.12; p.life += 1; }
  let alive = 0;
  for (const p of fx.particles) if (p.life < p.max && p.y < GROUND + 4) fx.particles[alive++] = p;
  fx.particles.length = alive;
  if (fx.shake > 0) fx.shake -= 1;
  if (fx.flash > 0) fx.flash -= 1;
}

/** `lag` is how far the shown moment is behind the last rules step, in track units: obstacles are drawn that much further away. */
export function drawRunner(ctx: CanvasRenderingContext2D, s: RunnerState, fx: RunnerFx, time: number, lag = 0) {
  const n = nightAmount(s.score), d = s.distance;
  ctx.save();
  if (fx.shake > 0) ctx.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND);
  sky.addColorStop(0, mix(SKY_TOP[0], SKY_TOP[1], n)); sky.addColorStop(1, mix(SKY_LOW[0], SKY_LOW[1], n));
  ctx.fillStyle = sky; ctx.fillRect(-10, -10, VIEW_W + 20, VIEW_H + 20);

  for (let i = 0; i < 46; i++) {
    const sx = (hash(i) * (VIEW_W + 40) - d * 0.015 * (0.5 + hash(i + 90))) % (VIEW_W + 40), x = sx < 0 ? sx + VIEW_W + 40 : sx;
    ctx.globalAlpha = (0.18 + 0.82 * n) * (0.55 + 0.45 * Math.sin(time / 420 + i * 2.1));
    ctx.fillStyle = '#fff'; const big = hash(i + 40) > 0.82 ? 2 : 1;
    ctx.fillRect(x - 20, hash(i + 20) * 176, big, big);
  }
  ctx.globalAlpha = 1;

  const orb = mix(ORB[0], ORB[1], n), glow = ctx.createRadialGradient(424, 66, 6, 424, 66, 62);
  glow.addColorStop(0, n > 0.5 ? 'rgba(190,210,255,.42)' : 'rgba(255,200,120,.5)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow; ctx.fillRect(360, 2, 130, 130);
  ctx.fillStyle = orb; ctx.beginPath(); ctx.arc(424, 66, 22, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.16 * n; ctx.fillStyle = '#64748b';
  ctx.beginPath(); ctx.arc(416, 60, 5, 0, Math.PI * 2); ctx.arc(432, 74, 4, 0, Math.PI * 2); ctx.arc(430, 56, 3, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = mix(FAR[0], FAR[1], n);
  ctx.beginPath(); ctx.moveTo(-10, GROUND);
  for (let x = -10; x <= VIEW_W + 10; x += 10) {
    const w = x + d * 0.06;
    ctx.lineTo(x, GROUND - 58 - 28 * Math.sin(w * 0.011) - 13 * Math.sin(w * 0.029 + 1.7) - 6 * Math.sin(w * 0.07));
  }
  ctx.lineTo(VIEW_W + 10, GROUND); ctx.closePath(); ctx.fill();

  ctx.fillStyle = mix(MID[0], MID[1], n);
  const cell = 34, shift = d * 0.22, first = Math.floor(shift / cell);
  for (let i = first - 1; i < first + VIEW_W / cell + 2; i++) {
    const v = hash(i * 1.37);
    if (v < 0.45) continue;
    const h = 12 + Math.round(v * 40), x = i * cell - shift;
    ctx.fillRect(x, GROUND - h, cell + 1, h);
    if (v > 0.8) ctx.fillRect(x + 8, GROUND - h - 8, 14, 8);
  }

  const soil = ctx.createLinearGradient(0, GROUND, 0, VIEW_H);
  soil.addColorStop(0, mix(SOIL[0], SOIL[1], n)); soil.addColorStop(1, mix([20, 8, 44], [3, 3, 16], n));
  ctx.fillStyle = soil; ctx.fillRect(-10, GROUND, VIEW_W + 20, VIEW_H - GROUND + 10);
  ctx.fillStyle = mix([244, 190, 255], [125, 211, 252], n); ctx.fillRect(-10, GROUND, VIEW_W + 20, 2);
  ctx.fillStyle = 'rgba(255,255,255,.2)';
  const g0 = Math.floor(d / 22);
  for (let i = g0 - 1; i < g0 + VIEW_W / 22 + 2; i++) {
    const v = hash(i * 3.1);
    if (v < 0.35) continue;
    ctx.fillRect(i * 22 - d + hash(i) * 10, GROUND + 7 + Math.round(hash(i + 5) * 22), 3 + Math.round(v * 9), 2);
  }

  ctx.save(); ctx.translate(lag, 0);
  s.obstacles.forEach((o) => { if (o.kind === 2) drawFlyer(ctx, o, time); else drawCrystals(ctx, o, Math.round(o.w * 13 + o.h)); });
  ctx.restore();

  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.beginPath(); ctx.ellipse(RUNNER.playerX + 20, GROUND + 3, Math.max(6, 17 - s.y * 0.1), 3, 0, 0, Math.PI * 2); ctx.fill();
  drawDragon(ctx, s, n);

  for (const p of fx.particles) { ctx.globalAlpha = 1 - p.life / p.max; ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, p.size, p.size); }
  ctx.globalAlpha = 1;
  if (fx.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${fx.flash / 40})`; ctx.fillRect(-10, -10, VIEW_W + 20, VIEW_H + 20); }
  ctx.restore();
}
