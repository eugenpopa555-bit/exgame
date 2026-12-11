import { useEffect, useRef } from 'react';
import type { NeuralLevels, NeuralPhase } from './NeuralVoiceDock';

const FALLBACK = ['rgb(47 155 255)', 'rgb(138 75 255)', 'rgb(255 63 176)', 'rgb(20 14 46)', 'rgb(8 6 20)', 'rgb(245 244 255)'] as const;
const TOKENS = ['--neural-blue', '--neural-violet', '--neural-pink', '--neural-core', '--neural-deep', '--foreground'] as const;
const THREADS = 7;
const STOPS = [0, 0.3, 0.55, 0.78, 1] as const;

type Ring = { age: number; power: number };
type Spark = { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number };
type Shard = { x: number; y: number; vy: number; spin: number; turn: number; size: number; age: number; life: number; kind: number };
type Pulse = { at: number; power: number };
type Mote = { thread: number; at: number; speed: number; down: boolean };

/**
 * The glass plasma orb with its hanging neural web. Everything is drawn live on one canvas from the real
 * voice levels: speech waves around the sphere, a light pulse per spoken burst, sparks, soft rings and short
 * holographic shapes that seem to rise out of the web while EX AI builds a longer answer.
 */
/** `bare` leaves only the plasma inside the sphere: no ring and no hanging web, so the web window below owns the threads. */
export function NeuralOrb({ phase, levels, bare = false }: { phase: NeuralPhase; levels: NeuralLevels; bare?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef({ phase, levels, bare });
  live.current = { phase, levels, bare };

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let paint: CanvasRenderingContext2D | null = null;
    try { paint = element.getContext('2d'); } catch { paint = null; }
    if (!paint) return;
    const ctx = paint;
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const style = getComputedStyle(element);
    const [blue, violet, pink, core, deep, light] = TOKENS.map((name, index) => style.getPropertyValue(name).trim() || (FALLBACK[index] ?? 'white')) as [string, string, string, string, string, string];
    const rings: Ring[] = []; const sparks: Spark[] = []; const shards: Shard[] = []; const pulses: Pulse[] = [];
    const motes: Mote[] = Array.from({ length: 16 }, (_, index) => ({ thread: index % THREADS, at: (index * 0.377) % 1, speed: 0.6 + ((index * 0.618) % 1) * 0.7, down: index % 2 === 0 }));
    let width = 0; let height = 0; let cx = 0; let cy = 0; let R = 1; let tip = 0;
    let ink: CanvasGradient | string = blue; let body: CanvasGradient | string = deep;
    let clock = 0; let spin = 0; let build = 0; let seenBeats = live.current.levels.beats; let seed = 7;
    let frame = 0; let last = 0;
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const safe = (make: () => CanvasGradient, colors: readonly string[], fallback: readonly string[], stops: readonly number[]): CanvasGradient => {
      try { const gradient = make(); colors.forEach((color, index) => gradient.addColorStop(stops[index] ?? 1, color)); return gradient; }
      catch { const gradient = make(); fallback.forEach((color, index) => gradient.addColorStop(stops[index] ?? 1, color)); return gradient; }
    };
    const resize = () => {
      const box = element.getBoundingClientRect();
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      width = box.width; height = box.height;
      element.width = Math.max(1, Math.round(width * ratio));
      element.height = Math.max(1, Math.round(height * ratio));
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      R = Math.min(width * 0.3, height * 0.26); cx = width / 2; cy = R * 1.5; tip = height - 3;
      ink = safe(() => ctx.createLinearGradient(cx - R * 1.2, 0, cx + R * 1.2, 0), [blue, violet, pink], [FALLBACK[0], FALLBACK[1], FALLBACK[2]], [0, 0.5, 1]);
      body = safe(() => ctx.createRadialGradient(cx - R * 0.1, cy + R * 0.1, R * 0.05, cx, cy, R), [core, deep], [FALLBACK[3], FALLBACK[4]], [0, 1]);
    };
    /** A point on hanging thread `index`, `f` of the way from the orb's rim down to the tip of the web. */
    const thread = (index: number, f: number): [number, number] => {
      const angle = Math.PI * (0.08 + 0.84 * (index / (THREADS - 1)));
      const ax = cx + Math.cos(angle) * R * 1.13; const ay = cy + Math.sin(angle) * R * 1.13;
      const base = cy + R * 1.13;
      const qx = ax * 0.86 + cx * 0.14; const qy = base + (tip - base) * 0.6;
      const g = 1 - f;
      return [g * g * ax + 2 * g * f * qx + f * f * cx, g * g * ay + 2 * g * f * qy + f * f * tip];
    };
    const glow = (x: number, y: number, radius: number, alpha: number) => {
      if (alpha < 0.02) return;
      ctx.globalAlpha = alpha * 0.16; ctx.beginPath(); ctx.arc(x, y, radius * 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = alpha; ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
    };
    const line = (from: [number, number], to: [number, number], alpha: number, unit: number, energy: number) => {
      if (alpha < 0.02) return;
      ctx.beginPath(); ctx.moveTo(from[0], from[1]); ctx.lineTo(to[0], to[1]);
      ctx.globalAlpha = alpha * 0.2; ctx.lineWidth = unit * (3.4 + 5 * energy); ctx.stroke();
      ctx.globalAlpha = alpha * (0.5 + 0.5 * energy); ctx.lineWidth = unit * (0.9 + 0.8 * energy); ctx.stroke();
    };

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now;
      const { phase: state, levels: heard } = live.current;
      const { mic, ai, power, orbit } = heard;
      const voice = Math.max(ai, mic * 0.7);
      if (!calm) clock += dt;
      // A long answer charges the scene: the vortex tightens and more light rises out of the web.
      build += ((ai > 0.06 ? 1 : 0) - build) * Math.min(1, dt * (ai > 0.06 ? 0.45 : 1.4));
      if (!calm) spin += dt * (0.22 + 2.1 * orbit + 0.9 * build + 0.5 * voice + (state === 'connecting' ? 0.8 : 0));
      const unit = width / 340;

      if (heard.beats !== seenBeats) {
        seenBeats = heard.beats;
        if (!calm) {
          const strength = heard.beat;
          rings.push({ age: 0, power: strength }); if (rings.length > 5) rings.shift();
          pulses.push({ at: 0, power: strength }); if (pulses.length > 5) pulses.shift();
          for (let index = 0; index < 3 + Math.round(3 * build); index++) {
            const angle = random() * Math.PI * 2; const speed = R * (0.5 + random() * 0.9);
            sparks.push({ x: cx + Math.cos(angle) * R * 1.05, y: cy + Math.sin(angle) * R * 1.05, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - R * 0.25, age: 0, life: 0.5 + random() * 0.6, size: 0.8 + random() * 1.4 });
          }
          if (random() < 0.35 + 0.6 * build) {
            const from = thread(Math.floor(random() * THREADS), 0.3 + random() * 0.5);
            shards.push({ x: from[0], y: from[1], vy: -R * (0.35 + random() * 0.4), spin: random() * 6, turn: (random() - 0.5) * 2.4, size: R * (0.07 + random() * 0.1), age: 0, life: 1.1 + random() * 0.9, kind: Math.floor(random() * 3) });
          }
          while (sparks.length > 60) sparks.shift();
          while (shards.length > 12) shards.shift();
        }
      }

      ctx.clearRect(0, 0, width, height);
      if (power < 0.01) return;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';

      // The glass sphere.
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = power; ctx.fillStyle = body;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.985, 0, Math.PI * 2); ctx.clip();
      ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = ink; ctx.fillStyle = ink;
      ctx.translate(cx, cy);
      for (let band = 0; band < 6; band++) {
        ctx.save();
        ctx.rotate(spin * (band % 2 ? 0.7 : 1) + band * 0.52);
        const swell = (0.3 + 0.24 * voice + 0.12 * build) * (1 - 0.35 * orbit);
        ctx.beginPath();
        for (let step = 0; step <= 24; step++) {
          const u = -1 + step / 12; const dome = 1 - u * u;
          const y = R * (swell * Math.sin(u * 2.6 + band * 1.3 + clock * (0.7 + band * 0.13)) * (0.35 + 0.65 * dome) + (band - 2.5) * 0.11 * dome);
          if (step) ctx.lineTo(u * R, y); else ctx.moveTo(u * R, y);
        }
        const shine = power * (0.55 + 0.45 * voice);
        ctx.globalAlpha = 0.11 * shine; ctx.lineWidth = R * 0.3; ctx.stroke();
        ctx.globalAlpha = 0.3 * shine; ctx.lineWidth = R * 0.09; ctx.stroke();
        ctx.globalAlpha = 0.75 * shine; ctx.lineWidth = R * 0.014; ctx.stroke();
        ctx.restore();
      }
      for (let index = 0; index < 14; index++) {
        const angle = spin * 1.3 + index * 0.9; const reach = R * (0.25 + 0.6 * ((index * 0.618) % 1));
        glow(Math.cos(angle) * reach, Math.sin(angle) * reach * 0.8, unit * (0.7 + voice), power * (0.35 + 0.5 * Math.abs(Math.sin(clock * 2 + index))));
      }
      ctx.restore();

      ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = ink; ctx.fillStyle = ink;
      if (!live.current.bare) {
      // Rim and the wide outer ring, breathing with the voice.
      const breathe = 1 + 0.035 * voice + 0.008 * Math.sin(clock * 1.6);
      ctx.globalAlpha = power; ctx.lineWidth = R * 0.035; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = power * (0.34 + 0.3 * voice); ctx.lineWidth = R * 0.11; ctx.beginPath(); ctx.arc(cx, cy, R * 1.11 * breathe, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = power * 0.1 * (1 + 2 * voice + build); ctx.lineWidth = R * 0.3; ctx.stroke();

      // Speech waves: fluid plasma contours around the orb, shaped by the real loudness.
      for (let wave = 0; wave < 3; wave++) {
        const amp = R * (0.012 + 0.1 * ai + 0.05 * mic);
        ctx.beginPath();
        for (let step = 0; step <= 60; step++) {
          const angle = (step / 60) * Math.PI * 2;
          const radius = R * (1.25 + 0.1 * wave) + amp * (0.6 * Math.sin(angle * 3 + clock * (1.5 + wave * 0.5) + wave) + 0.4 * Math.sin(angle * 5 - clock * 2.1 + wave * 2));
          const x = cx + Math.cos(angle) * radius; const y = cy + Math.sin(angle) * radius;
          if (step) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
        ctx.closePath();
        const alpha = power * (0.1 + 0.65 * voice) * (1 - wave * 0.26);
        ctx.globalAlpha = alpha * 0.25; ctx.lineWidth = unit * 5; ctx.stroke();
        ctx.globalAlpha = alpha; ctx.lineWidth = unit * 1.1; ctx.stroke();
      }
      for (let index = rings.length - 1; index >= 0; index--) {
        const ring = rings[index]!; ring.age += dt / 0.95;
        if (ring.age >= 1) { rings.splice(index, 1); continue; }
        ctx.globalAlpha = power * ring.power * (1 - ring.age) * 0.55; ctx.lineWidth = unit * (1.2 + 5 * (1 - ring.age));
        ctx.beginPath(); ctx.arc(cx, cy, R * (1.12 + ring.age * 0.75), 0, Math.PI * 2); ctx.stroke();
      }

      // The hanging web: pulses run down from the orb when EX AI speaks, and up to it while you speak.
      for (const pulse of pulses) pulse.at += dt * 1.5;
      while (pulses[0] && pulses[0].at > 1.25) pulses.shift();
      const surge = (f: number) => {
        let value = mic * Math.max(0, Math.sin(Math.PI * 2 * (f * 1.3 + clock * 1.6)));
        for (const pulse of pulses) value = Math.max(value, pulse.power * Math.max(0, 1 - Math.abs(f - pulse.at) / 0.18));
        return Math.min(1, value);
      };
      const sweep = state === 'connecting' ? (clock * 0.7) % 1.3 : -1;
      const lit = (f: number) => power * (sweep < 0 ? 1 : 0.3 + 0.7 * Math.max(0, 1 - Math.abs(f - sweep) / 0.3)) * (0.62 + 0.38 * surge(f));
      for (let index = 0; index < THREADS; index++) {
        for (let stop = 1; stop < STOPS.length; stop++) {
          const a = STOPS[stop - 1] ?? 0; const b = STOPS[stop] ?? 1; const mid = (a + b) / 2;
          line(thread(index, a), thread(index, mid), lit(mid), unit, surge(mid));
          line(thread(index, mid), thread(index, b), lit(mid), unit, surge(mid));
        }
        for (const f of STOPS) {
          if (f === 0 || (f === 1 && index !== 3)) continue;
          const [x, y] = thread(index, f);
          if (index && f < 1) line(thread(index - 1, f), [x, y], lit(f) * 0.8, unit, surge(f));
          glow(x, y, unit * (1.5 + 2.6 * surge(f)), lit(f) * (0.75 + 0.25 * Math.sin(clock * 2 + index * 1.7 + f * 9)));
        }
      }
      if (!calm) for (const mote of motes) {
        const down = mic > ai ? false : mote.down;
        mote.at = (mote.at + dt * (down ? 1 : -1) * mote.speed * (0.14 + 0.8 * Math.max(ai, mic)) + 1) % 1;
        const [x, y] = thread(mote.thread, mote.at);
        glow(x, y, unit * (1 + 1.5 * voice), power * Math.sin(Math.PI * mote.at) * 0.9);
      }

      // Sparks and short holographic shapes born from the voice.
      for (let index = sparks.length - 1; index >= 0; index--) {
        const spark = sparks[index]!; spark.age += dt;
        if (spark.age >= spark.life) { sparks.splice(index, 1); continue; }
        spark.x += spark.vx * dt; spark.y += spark.vy * dt; spark.vx *= 1 - dt * 1.8; spark.vy *= 1 - dt * 1.8;
        glow(spark.x, spark.y, unit * spark.size, power * (1 - spark.age / spark.life));
      }
      for (let index = shards.length - 1; index >= 0; index--) {
        const shard = shards[index]!; shard.age += dt;
        if (shard.age >= shard.life) { shards.splice(index, 1); continue; }
        shard.y += shard.vy * dt; shard.spin += shard.turn * dt;
        const life = shard.age / shard.life;
        ctx.save(); ctx.translate(shard.x, shard.y); ctx.rotate(shard.spin);
        ctx.globalAlpha = power * Math.sin(Math.PI * life) * 0.7; ctx.lineWidth = unit * 1.1;
        ctx.beginPath();
        if (shard.kind === 0) ctx.arc(0, 0, shard.size, 0, Math.PI * 1.3);
        else if (shard.kind === 1) { ctx.moveTo(0, -shard.size); ctx.lineTo(shard.size * 0.6, 0); ctx.lineTo(0, shard.size); ctx.lineTo(-shard.size * 0.6, 0); ctx.closePath(); }
        else { ctx.moveTo(-shard.size, 0); ctx.lineTo(shard.size, 0); ctx.moveTo(-shard.size * 0.5, shard.size * 0.4); ctx.lineTo(shard.size * 0.7, shard.size * 0.4); }
        ctx.stroke(); ctx.restore();
      }

      }

      // Glass highlight.
      ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = light;
      ctx.save(); ctx.translate(cx + R * 0.36, cy - R * 0.52); ctx.rotate(0.62);
      ctx.globalAlpha = power * 0.13; ctx.beginPath(); ctx.ellipse(0, 0, R * 0.36, R * 0.13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = power * 0.3; ctx.beginPath(); ctx.ellipse(R * 0.1, -R * 0.02, R * 0.12, R * 0.04, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
    };
    const wake = () => {
      cancelAnimationFrame(frame); last = 0;
      if (!document.hidden) frame = requestAnimationFrame(draw);
    };
    resize();
    const watcher = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
    watcher?.observe(element);
    document.addEventListener('visibilitychange', wake);
    wake();
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', wake);
      watcher?.disconnect();
      element.width = 1; element.height = 1;
    };
  }, []);

  return <canvas ref={canvas} className="exai-voice-orb" data-phase={phase} data-bare={bare} aria-hidden="true" />;
}
