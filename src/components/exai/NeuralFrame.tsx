import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { saveAiPicture } from '@/lib/ex-ai-save';
import type { VoicePicture } from '@/lib/ex-ai-voice';

const FALLBACK = ['rgb(47 155 255)', 'rgb(138 75 255)', 'rgb(255 63 176)'] as const;
const TOKENS = ['--neural-blue', '--neural-violet', '--neural-pink'] as const;
type Point = [number, number];
type Strand = { from: Point; to: number; bend: number; group: number };

const mix = (a: Point, b: Point, f: number): Point => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];

/**
 * The window of web that opens in the middle of the voice page while EX AI makes a picture: threads come
 * down from the orb and up from the buttons, join into a frame, and the picture is spun inside it.
 * Drawn live; tapping the finished picture saves it while the conversation keeps running.
 */
export function NeuralFrame({ picture, ru, onClose }: { picture: VoicePicture; ru: boolean; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const live = useRef<'pending' | 'ready'>('pending');
  live.current = picture.state === 'pending' ? 'pending' : 'ready';

  useEffect(() => {
    const element = canvas.current; const target = box.current;
    if (!element || !target) return;
    let paint: CanvasRenderingContext2D | null = null;
    try { paint = element.getContext('2d'); } catch { paint = null; }
    if (!paint) return;
    const ctx = paint;
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const style = getComputedStyle(element);
    const colors = TOKENS.map((name, index) => style.getPropertyValue(name).trim() || (FALLBACK[index] ?? 'white'));
    let width = 0; let height = 0; let unit = 1;
    let x0 = 0; let y0 = 0; let x1 = 0; let y1 = 0; let radius = 0;
    let inner: Point[] = []; let outer: Point[] = []; let strands: Strand[] = [];
    let ink: CanvasGradient | string = colors[0] ?? 'white';
    let clock = 0; let grow = calm ? 1 : 0; let weave = live.current === 'ready' ? 0 : 1; let flash = 0; let wasReady = live.current === 'ready';
    let frame = 0; let last = 0;

    const resize = () => {
      const area = element.getBoundingClientRect(); const rect = target.getBoundingClientRect();
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      width = area.width; height = area.height; unit = Math.max(0.7, width / 340);
      element.width = Math.max(1, Math.round(width * ratio)); element.height = Math.max(1, Math.round(height * ratio));
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      x0 = rect.left - area.left; y0 = rect.top - area.top; x1 = x0 + rect.width; y1 = y0 + rect.height;
      radius = Math.min(22, rect.width / 6);
      const gap = 13 * unit; const at = (f: number, a: number, b: number) => a + (b - a) * f;
      // Fourteen knots clockwise from the top-left corner: five on top, two right, five below, two left.
      const knots: { p: Point; n: Point }[] = [];
      for (let i = 0; i < 5; i++) knots.push({ p: [at(i / 4, x0, x1), y0], n: [i === 0 ? -0.7 : i === 4 ? 0.7 : 0, i === 0 || i === 4 ? -0.7 : -1] });
      for (let i = 1; i <= 2; i++) knots.push({ p: [x1, at(i / 3, y0, y1)], n: [1, 0] });
      for (let i = 0; i < 5; i++) knots.push({ p: [at(i / 4, x1, x0), y1], n: [i === 0 ? 0.7 : i === 4 ? -0.7 : 0, i === 0 || i === 4 ? 0.7 : 1] });
      for (let i = 1; i <= 2; i++) knots.push({ p: [x0, at(i / 3, y1, y0)], n: [-1, 0] });
      inner = knots.map((knot) => knot.p);
      outer = knots.map((knot) => [knot.p[0] + knot.n[0] * gap, knot.p[1] + knot.n[1] * gap]);
      const top: Point = [width / 2, 0]; const low: Point = [width / 2, height]; const left: Point = [width * 0.22, height]; const right: Point = [width * 0.78, height];
      strands = [
        ...[0, 1, 2, 3, 4].map((to) => ({ from: top, to, bend: (to - 2) * 0.05, group: 0 })),
        ...[8, 9, 10].map((to) => ({ from: low, to, bend: (9 - to) * 0.05, group: 1 })),
        ...[6, 7, 8].map((to) => ({ from: right, to, bend: 0.04, group: 2 })),
        ...[10, 11, 12].map((to) => ({ from: left, to, bend: -0.04, group: 3 })),
      ];
      try {
        const gradient = ctx.createLinearGradient(0, 0, width, 0);
        colors.forEach((color, index) => gradient.addColorStop(index / (colors.length - 1), color));
        ink = gradient;
      } catch { ink = FALLBACK[1]; }
    };
    /** A point `f` of the way along a slightly sagging strand. */
    const along = (strand: Strand, f: number): Point => {
      const to = outer[strand.to] ?? strand.from;
      const mid = mix(strand.from, to, 0.5);
      const control: Point = [mid[0] + (to[1] - strand.from[1]) * strand.bend, mid[1] - (to[0] - strand.from[0]) * strand.bend];
      const g = 1 - f;
      return [g * g * strand.from[0] + 2 * g * f * control[0] + f * f * to[0], g * g * strand.from[1] + 2 * g * f * control[1] + f * f * to[1]];
    };
    const thread = (points: Point[], alpha: number, thick = 1) => {
      if (alpha < 0.02 || points.length < 2) return;
      ctx.beginPath();
      points.forEach((point, index) => (index ? ctx.lineTo(point[0], point[1]) : ctx.moveTo(point[0], point[1])));
      ctx.globalAlpha = alpha * 0.2; ctx.lineWidth = unit * 4.2 * thick; ctx.stroke();
      ctx.globalAlpha = alpha; ctx.lineWidth = unit * 1.05 * thick; ctx.stroke();
    };
    const glow = (point: Point, size: number, alpha: number) => {
      if (alpha < 0.02) return;
      ctx.globalAlpha = alpha * 0.18; ctx.beginPath(); ctx.arc(point[0], point[1], size * 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = alpha; ctx.beginPath(); ctx.arc(point[0], point[1], size, 0, Math.PI * 2); ctx.fill();
    };
    const outline = () => {
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(x0, y0, x1 - x0, y1 - y0, radius); else ctx.rect(x0, y0, x1 - x0, y1 - y0);
    };
    /** A point `f` of the way round the picture's edge, clockwise from the top-left corner. */
    const edge = (f: number): Point => {
      const w = x1 - x0; const h = y1 - y0; let d = (((f % 1) + 1) % 1) * 2 * (w + h);
      if (d < w) return [x0 + d, y0]; d -= w;
      if (d < h) return [x1, y0 + d]; d -= h;
      if (d < w) return [x1 - d, y1]; d -= w;
      return [x0, y1 - d];
    };

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now;
      const ready = live.current === 'ready';
      if (!calm) clock += dt;
      grow = Math.min(1, grow + dt / 1.3);
      weave += ((ready ? 0 : 1) - weave) * Math.min(1, dt * 3.2);
      if (ready && !wasReady) flash = 1;
      wasReady = ready; flash = Math.max(0, flash - dt * 1.4);
      ctx.clearRect(0, 0, width, height);
      if (x1 - x0 < 8 || !inner.length) return;
      const reach = 1 - (1 - grow) ** 3;
      const ring = Math.max(0, (reach - 0.55) / 0.45);
      ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = ink; ctx.fillStyle = ink;

      // Threads from the orb above and the buttons below reach for the frame and meet it.
      strands.forEach((strand, index) => {
        const points: Point[] = [];
        for (let step = 0; step <= 12; step++) points.push(along(strand, (step / 12) * reach));
        thread(points, 0.5);
        const next = strands[index + 1];
        if (next && next.group === strand.group) for (const f of [0.5, 0.78]) if (reach > f) thread([along(strand, f), along(next, f)], 0.3 * Math.min(1, (reach - f) * 5));
        if (!ready && !calm && reach > 0.9) glow(along(strand, (clock * 0.55 + index * 0.37) % 1), unit * 1.5, 0.85);
      });

      // The frame itself: a scalloped outer thread tied to the picture's edge at every knot.
      for (let index = 0; index < outer.length; index++) {
        const a = outer[index]; const b = outer[(index + 1) % outer.length]; const ia = inner[index]; const ib = inner[(index + 1) % inner.length];
        if (!a || !b || !ia || !ib) continue;
        const sag = mix(mix(a, b, 0.5), mix(ia, ib, 0.5), 0.62);
        const curve: Point[] = [];
        for (let step = 0; step <= 6; step++) { const f = step / 6; const g = 1 - f; curve.push([g * g * a[0] + 2 * g * f * sag[0] + f * f * b[0], g * g * a[1] + 2 * g * f * sag[1] + f * f * b[1]]); }
        thread(curve, 0.55 * ring);
        thread([ia, a], 0.5 * ring);
        glow(a, unit * (1.3 + 0.5 * Math.sin(clock * 2.4 + index)), 0.7 * ring);
      }
      outline();
      ctx.globalAlpha = 0.16 * ring; ctx.lineWidth = unit * 7; ctx.stroke();
      ctx.globalAlpha = 0.85 * ring; ctx.lineWidth = unit * 1.5; ctx.stroke();
      if (flash > 0.02) { outline(); ctx.globalAlpha = flash * 0.5; ctx.lineWidth = unit * (6 + 20 * (1 - flash)); ctx.stroke(); }

      if (weave > 0.02 && ring > 0) {
        // Inside, the picture is being spun: a spiral of web grows from the centre out to the frame, again and again.
        if (!calm) for (let tail = 0; tail < 12; tail++) glow(edge(clock * 0.16 - tail * 0.008), unit * (2.4 - tail * 0.15), weave * ring * (1 - tail / 12));
        ctx.save(); outline(); ctx.clip();
        const centre: Point = [(x0 + x1) / 2, (y0 + y1) / 2];
        for (const knot of inner) thread([centre, knot], 0.2 * weave * ring, 0.8);
        const total = inner.length * 7;
        const cycle = calm ? 1 : (clock * 0.2) % 1.2;
        const done = Math.min(1, cycle); const dim = cycle > 1 ? (1.2 - cycle) / 0.2 : 1;
        const spiral: Point[] = [];
        for (let k = 0; k <= Math.floor(done * total); k++) { const knot = inner[k % inner.length]; if (knot) spiral.push(mix(centre, knot, 0.06 + 0.92 * (k / total))); }
        thread(spiral, 0.6 * weave * ring * dim);
        const head = spiral.at(-1);
        if (head && !calm) glow(head, unit * 2.6, weave * ring * dim);
        ctx.restore();
      }
    };

    resize();
    const watcher = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    watcher?.observe(element); watcher?.observe(target);
    window.addEventListener('resize', resize);
    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); watcher?.disconnect(); window.removeEventListener('resize', resize); };
  }, []);

  const url = picture.state === 'ready' ? picture.url : null;
  const video = picture.state === 'video' ? picture : null;
  const seeking = picture.state === 'pending' && picture.kind === 'video';
  const searching = picture.state === 'pending' && picture.kind === 'search';
  const photos = picture.state === 'photos' ? picture : null;
  const info = picture.state === 'info' ? picture.info : null;
  return <div className="exai-voice-frame" data-state={picture.state}>
    <div ref={box} className="exai-voice-picture" data-shape={picture.shape} onClick={(event) => event.stopPropagation()}>
      {video
        ? <iframe src={`https://www.youtube-nocookie.com/embed/${video.videoId}?playsinline=1&rel=0`} title={video.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
        : photos
        ? <div className="exai-voice-photos" role="group" aria-label={photos.title}>{photos.photos.map((photo, index) => <button key={photo.url} type="button" aria-label={`${ru ? 'Сохранить фото' : 'Salvează poza'} ${index + 1}${photo.title ? `: ${photo.title}` : ''}`} onClick={(event) => { event.stopPropagation(); void saveAiPicture(photo.url); }}><img src={photo.url} alt={photo.title} loading={index ? 'lazy' : 'eager'} referrerPolicy="no-referrer" /><em>{index + 1}/{photos.photos.length}{photo.title ? ` · ${photo.title}` : ''}</em></button>)}</div>
        : info
        ? <article className="exai-voice-info">
          {info.title && <h3>{info.title}</h3>}
          <ul>{info.points.map((point) => <li key={point}>{point}</li>)}</ul>
          {info.sources.length > 0 && <p>{info.sources.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer" onClick={(event) => event.stopPropagation()}>{source.title}</a>)}</p>}
        </article>
        : url
        ? <button type="button" aria-label={ru ? 'Скачать картинку' : 'Descarcă poza'} onClick={(event) => { event.stopPropagation(); void saveAiPicture(url); }}><img src={url} alt={ru ? 'Картинка, созданная EX AI' : 'Poza creată de EX AI'} /></button>
        : <span role="status">{searching ? (ru ? 'EX AI ищет в интернете…' : 'EX AI caută pe internet…') : seeking ? (ru ? 'EX AI ищет на YouTube…' : 'EX AI caută pe YouTube…') : (ru ? 'EX AI создаёт картинку…' : 'EX AI creează poza…')}</span>}
    </div>
    <canvas ref={canvas} aria-hidden="true" />
    <button type="button" className="exai-voice-frame-close" aria-label={photos || info || searching ? (ru ? 'Закрыть результаты' : 'Închide rezultatele') : video ? (ru ? 'Закрыть видео' : 'Închide videoclipul') : (ru ? 'Закрыть картинку' : 'Închide poza')} onClick={(event) => { event.stopPropagation(); onClose(); }}><X /></button>
    {url && <small>{ru ? 'Нажми на картинку, чтобы скачать' : 'Atinge poza ca să o descarci'}</small>}
    {video && <small>{video.title}</small>}
    {photos && <small>{ru ? 'Листай · нажми на фото, чтобы сохранить' : 'Glisează · atinge poza ca să o salvezi'}</small>}
  </div>;
}
