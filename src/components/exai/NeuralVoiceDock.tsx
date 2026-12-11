import { useEffect, useRef } from 'react';

export type NeuralPhase = 'connecting' | 'live' | 'thinking' | 'ended' | 'off';
/** Live values the web shares with the orb above it; written every frame, never rendered through React. */
export type NeuralLevels = { mic: number; ai: number; power: number; orbit: number; beats: number; beat: number };
export const createNeuralLevels = (): NeuralLevels => ({ mic: 0, ai: 0, power: 0, orbit: 0, beats: 0, beat: 0 });
export type NeuralStreams = { microphone: MediaStream | undefined; playback: MediaStream | undefined };

type Tap = { stream: MediaStream; source: MediaStreamAudioSourceNode; analyser: AnalyserNode; data: Uint8Array<ArrayBuffer> };

/** Reads the real loudness of the microphone and of the EX AI voice; never routes audio anywhere. */
function createMeter() {
  let context: AudioContext | null = null;
  const taps = new Map<string, Tap>();
  const drop = (kind: string) => {
    const tap = taps.get(kind);
    if (!tap) return;
    try { tap.source.disconnect(); } catch { /* Already released. */ }
    taps.delete(kind);
  };
  return {
    read(kind: 'mic' | 'ai', stream: MediaStream | undefined) {
      if (!stream || !stream.getAudioTracks().some((track) => track.readyState === 'live')) { drop(kind); return 0; }
      let tap = taps.get(kind);
      if (!tap || tap.stream !== stream) {
        drop(kind);
        try {
          if (typeof AudioContext === 'undefined') return 0;
          context ??= new AudioContext();
          const source = context.createMediaStreamSource(stream);
          const analyser = context.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          tap = { stream, source, analyser, data: new Uint8Array(analyser.fftSize) };
          taps.set(kind, tap);
        } catch { return 0; }
      }
      if (context?.state === 'suspended') void context.resume().catch(() => undefined);
      tap.analyser.getByteTimeDomainData(tap.data);
      let sum = 0;
      for (const value of tap.data) { const sample = (value - 128) / 128; sum += sample * sample; }
      return Math.min(1, Math.sqrt(sum / tap.data.length) * 5);
    },
    close() {
      for (const kind of [...taps.keys()]) drop(kind);
      void context?.close().catch(() => undefined);
      context = null;
    },
  };
}

const RATIO = 1845 / 853;
const SPAN = 0.295;
const COLUMNS = [0.3, 0.46, 0.62, 0.76, 0.89, 1] as const;
const ROWS = [-1, -2 / 3, -1 / 3, 0, 1 / 3, 2 / 3, 1] as const;
const FALLBACK = ['rgb(47 155 255)', 'rgb(138 75 255)', 'rgb(255 63 176)', 'rgb(255 51 85)'] as const;
const clamp = (value: number) => Math.min(1, Math.max(0, value));

type Particle = { row: number; side: 1 | -1; at: number; speed: number; seed: number };

/** Interactive neural web joining the three voice controls; every light is driven by the call state and real audio levels. */
export function NeuralVoiceDock({ phase, micMuted, streams, levels, children }: {
  phase: NeuralPhase;
  micMuted: boolean;
  streams: () => NeuralStreams;
  levels?: NeuralLevels;
  children: React.ReactNode;
}) {
  const dock = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef({ phase, micMuted, streams, levels });
  live.current = { phase, micMuted, streams, levels };

  useEffect(() => {
    const element = canvas.current;
    const host = dock.current;
    if (!element || !host) return;
    let paint: CanvasRenderingContext2D | null = null;
    try { paint = element.getContext('2d'); } catch { paint = null; }
    if (!paint) return;
    const ctx = paint;
    const meter = createMeter();
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const style = getComputedStyle(host);
    const colors = (['--neural-blue', '--neural-violet', '--neural-pink', '--neural-red'] as const).map((name, index) => style.getPropertyValue(name).trim() || (FALLBACK[index] ?? 'white'));
    const particles: Particle[] = Array.from({ length: 34 }, (_, index) => ({
      row: index % ROWS.length,
      side: index % 2 ? 1 : -1,
      at: (index * 0.377) % 1,
      speed: 0.6 + ((index * 0.618) % 1) * 0.8,
      seed: (index * 0.271) % 1,
    }));
    let width = 0; let height = 0; let ink: CanvasGradient | string = 'white';
    let power = 0; let mic = 0; let ai = 0; let flow = 0; let orbit = 0; let hush = 0; let clock = 0;
    let slow = 0; let sinceBeat = 1; const pulses: { at: number; power: number }[] = [];
    let frame = 0; let last = 0; let shown = { level: -1, mic: -1, ai: -1 };

    const resize = () => {
      const box = element.getBoundingClientRect();
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      width = box.width; height = box.height || box.width / RATIO;
      element.width = Math.max(1, Math.round(width * ratio));
      element.height = Math.max(1, Math.round(height * ratio));
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const gradient = ctx.createLinearGradient(width * 0.08, 0, width * 0.92, 0);
      try {
        gradient.addColorStop(0, colors[0] ?? FALLBACK[0]); gradient.addColorStop(0.5, colors[1] ?? FALLBACK[1]);
        gradient.addColorStop(0.8, colors[2] ?? FALLBACK[2]); gradient.addColorStop(1, colors[3] ?? FALLBACK[3]);
        ink = gradient;
      } catch {
        const safe = ctx.createLinearGradient(width * 0.08, 0, width * 0.92, 0);
        FALLBACK.forEach((color, index) => safe.addColorStop([0, 0.5, 0.8, 1][index] ?? 1, color));
        ink = safe;
      }
    };
    const reach = (t: number) => 0.15 + 0.24 * Math.pow(1 - Math.abs(t), 1.3);
    const point = (side: number, t: number, s: number): [number, number] => [
      (0.5 + side * SPAN * (t + 0.09 * Math.sin(Math.PI * t) * (1 - s * s))) * width,
      (0.5 + s * reach(t)) * height,
    ];
    /** How lit a place is: lights spread from the core outwards and fade back the same way. */
    const lit = (side: number, t: number) => {
      const state = live.current;
      let value = clamp((power * 1.6 - t) / 0.6);
      if (state.phase === 'connecting') value *= 0.3 + 0.7 * clamp(1 - Math.abs(t - ((clock * 0.55) % 1.4)) / 0.32);
      if (side < 0) value *= 1 - 0.7 * hush * t;
      return value;
    };
    const wave = (t: number) => {
      const inward = Math.max(0, Math.sin(Math.PI * 2 * (t * 1.4 + clock * 1.5)));
      const outward = Math.max(0, Math.sin(Math.PI * 2 * (t * 1.4 - clock * 1.5)));
      return mic * inward * (1 - hush) + ai * outward;
    };
    /** Word pulses: each burst of the EX AI voice sends one wave of light from the core out to the buttons. */
    const surge = (t: number) => { let value = 0; for (const pulse of pulses) value = Math.max(value, pulse.power * clamp(1 - Math.abs(t - pulse.at) / 0.17)); return value; };
    const stroke = (from: [number, number], to: [number, number], alpha: number, unit: number, energy: number) => {
      if (alpha < 0.02) return;
      ctx.beginPath(); ctx.moveTo(from[0], from[1]); ctx.lineTo(to[0], to[1]);
      ctx.globalAlpha = alpha * 0.22; ctx.lineWidth = unit * (4 + 5 * energy); ctx.stroke();
      ctx.globalAlpha = alpha * (0.6 + 0.4 * energy); ctx.lineWidth = unit * (1 + 0.7 * energy); ctx.stroke();
    };
    const dot = (x: number, y: number, radius: number, alpha: number) => {
      if (alpha < 0.02) return;
      ctx.globalAlpha = alpha * 0.16; ctx.beginPath(); ctx.arc(x, y, radius * 2.3, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = alpha; ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
    };

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now;
      const state = live.current;
      if (!calm) clock += dt;
      const sources = state.phase === 'live' || state.phase === 'thinking' ? state.streams() : { microphone: undefined, playback: undefined };
      const heardMic = state.micMuted ? 0 : meter.read('mic', sources.microphone);
      const heardAi = meter.read('ai', sources.playback);
      const ease = (current: number, target: number, rise: number, fall: number) => current + (target - current) * Math.min(1, dt * (target > current ? rise : fall));
      mic = ease(mic, heardMic, 18, 5); ai = ease(ai, heardAi, 18, 5);
      power = ease(power, state.phase === 'off' ? 0 : state.phase === 'ended' ? 0.34 : state.phase === 'connecting' ? 0.8 : 1, 1.6, 3.2);
      orbit = ease(orbit, state.phase === 'thinking' ? 1 : 0, 4, 4);
      hush = ease(hush, state.micMuted ? 1 : 0, 6, 6);
      flow = ease(flow, ai > 0.05 ? 1 : mic > 0.05 ? -1 : state.phase === 'connecting' ? 0.7 : 0.12, 5, 5);
      const energy = Math.max(mic * (1 - hush), ai);
      slow = ease(slow, ai, 3, 3); sinceBeat += dt;
      const out = state.levels;
      if (!calm && ai > 0.08 && ai - slow > 0.06 && sinceBeat > 0.17) {
        sinceBeat = 0;
        const strength = Math.min(1, 0.4 + ai);
        pulses.push({ at: 0, power: strength });
        if (pulses.length > 6) pulses.shift();
        if (out) { out.beats++; out.beat = strength; }
      }
      for (const pulse of pulses) pulse.at += dt * 1.7;
      while (pulses[0] && pulses[0].at > 1.25) pulses.shift();
      if (out) { out.mic = mic * (1 - hush); out.ai = ai; out.power = power; out.orbit = orbit; }
      const unit = width / 440;

      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineCap = 'round';

      for (const side of [-1, 1] as const) {
        const steps = [0, ...COLUMNS];
        for (const s of ROWS) for (let index = 1; index < steps.length; index++) {
          const a = steps[index - 1] ?? 0; const b = steps[index] ?? 1;
          stroke(point(side, a, s), point(side, b, s), lit(side, (a + b) / 2), unit, Math.max(energy, surge((a + b) / 2)));
        }
        for (const t of COLUMNS) {
          if (t < 1) for (let index = 1; index < ROWS.length; index++) {
            stroke(point(side, t, ROWS[index - 1] ?? 0), point(side, t, ROWS[index] ?? 0), lit(side, t), unit, Math.max(energy, surge(t)));
          }
          for (const s of ROWS) {
            if (t === 1 && Math.abs(s) < 0.9) continue;
            const [x, y] = point(side, t, s);
            dot(x, y, unit * (1.5 + 2.2 * wave(t) + 3 * surge(t)), lit(side, t) * (0.75 + 0.25 * Math.sin(clock * 2 + t * 9 + s * 5)));
          }
        }
      }
      const top = point(1, 0, -1); const bottom = point(1, 0, 1); const rings = height * 0.885;
      stroke([top[0], top[1]], [top[0], height * 0.27], lit(1, 0.3), unit, energy);
      stroke([bottom[0], height * 0.73], [bottom[0], rings], lit(1, 0.3), unit, energy);
      dot(top[0], top[1], unit * (2.6 + 2 * energy), lit(1, 0.2));
      dot(bottom[0], bottom[1], unit * (2.6 + 2 * energy), lit(1, 0.2));
      [0.165, 0.118, 0.07].forEach((radius, index) => {
        ctx.globalAlpha = lit(1, 0.2 + index * 0.1) * (0.75 - index * 0.12);
        ctx.lineWidth = unit * 1.3;
        ctx.setLineDash([unit * (26 - index * 6), unit * (9 + index * 3)]);
        ctx.lineDashOffset = clock * unit * (index % 2 ? 22 : -16);
        ctx.beginPath(); ctx.ellipse(width / 2, rings, width * radius * (1 + 0.06 * energy), width * radius * 0.17, 0, 0, Math.PI * 2); ctx.stroke();
      });
      ctx.setLineDash([]);

      if (!calm) for (const particle of particles) {
        particle.at = (particle.at + dt * flow * particle.speed * (0.16 + 0.75 * energy) + 1) % 1;
        const t = 0.4 + particle.at * 0.6;
        const [lx, ly] = point(particle.side, t, ROWS[particle.row] ?? 0);
        const angle = particle.seed * Math.PI * 2 + clock * (1.4 + particle.speed);
        const radius = width * 0.117 * (1.12 + 0.3 * particle.seed);
        const x = lx + (width / 2 + Math.cos(angle) * radius - lx) * orbit;
        const y = ly + (height / 2 + Math.sin(angle) * radius * 0.94 - ly) * orbit;
        dot(x, y, unit * (1.2 + 1.4 * energy + 0.6 * orbit), (lit(particle.side, t * (1 - orbit)) * Math.sin(Math.PI * particle.at) * (1 - orbit) + orbit * power) * 0.95);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';

      const next = { level: Math.round(energy * 25) / 25, mic: Math.round(mic * (1 - hush) * 25) / 25, ai: Math.round(ai * 25) / 25 };
      if (next.level !== shown.level) host.style.setProperty('--neural-level', String(next.level));
      if (next.mic !== shown.mic) host.style.setProperty('--neural-mic', String(next.mic));
      if (next.ai !== shown.ai) host.style.setProperty('--neural-ai', String(next.ai));
      shown = next;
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
      meter.close();
      element.width = 1; element.height = 1;
    };
  }, []);

  return <div ref={dock} className="neural-dock" data-phase={phase} data-mic-muted={micMuted}>
    <canvas ref={canvas} aria-hidden="true" />
    {children}
  </div>;
}
