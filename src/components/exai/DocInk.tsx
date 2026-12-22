import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { INK_PAGES_MAX, INK_POINTS_MAX, INK_STROKES_MAX, INK_WIDTH, inkPoint, type InkStroke } from '@/lib/ex-doc-ink';
import type { Words } from './GuestAi';

type Sheet = { url: string; ratio: number };

/** The real pages of a PDF file, each with a layer the person writes on with a finger, a pen or the mouse. */
export function InkPages({ file, strokes, onStrokes, pen, color, T }: { file: Blob; strokes: InkStroke[]; onStrokes: (next: InkStroke[]) => void; pen: boolean; color: string; T: Words }) {
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    const urls: string[] = [];
    setSheets([]); setFailed(false);
    void (async () => {
      const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
      const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
      try {
        const pdf = await task.promise;
        for (let number = 1; number <= Math.min(pdf.numPages, INK_PAGES_MAX) && live; number += 1) {
          const page = await pdf.getPage(number);
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: 1100 / base.width });
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
          await page.render({ canvas, viewport }).promise;
          // Each page is kept as a picture, so many pages do not fill the phone's memory.
          const picture = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.9));
          canvas.width = 0; canvas.height = 0;
          if (!picture || !live) break;
          const url = URL.createObjectURL(picture);
          urls.push(url);
          setSheets((before) => [...before, { url, ratio: base.width / base.height }]);
        }
      } finally { void task.destroy(); }
    })().catch((error: unknown) => { console.error('document pages failed', error); if (live) setFailed(true); });
    return () => { live = false; urls.forEach((url) => URL.revokeObjectURL(url)); };
  }, [file]);
  if (failed) return <p className="exink-wait" role="alert">{T('Foaia nu a putut fi deschisă pentru scris.', 'Не удалось открыть лист для письма.', 'The page could not be opened for writing.')}</p>;
  if (!sheets.length) return <p className="exink-wait" role="status">{T('Se deschide foaia…', 'Лист открывается…', 'Opening the page…')}</p>;
  return <div className="exink-pages">
    {sheets.map((sheet, index) => <InkSheet key={sheet.url} sheet={sheet} index={index} strokes={strokes} onStrokes={onStrokes} pen={pen} color={color} label={T(`Foaia ${index + 1}`, `Лист ${index + 1}`, `Page ${index + 1}`)} />)}
  </div>;
}

function InkSheet({ sheet, index, strokes, onStrokes, pen, color, label }: { sheet: Sheet; index: number; strokes: InkStroke[]; onStrokes: (next: InkStroke[]) => void; pen: boolean; color: string; label: string }) {
  const layer = useRef<HTMLCanvasElement>(null);
  const current = useRef<InkStroke | null>(null);
  const line = useCallback((context: CanvasRenderingContext2D, stroke: InkStroke, from = 0) => {
    const { width, height } = context.canvas;
    context.strokeStyle = stroke.color; context.fillStyle = stroke.color;
    context.lineWidth = Math.max(1, stroke.width * width); context.lineCap = 'round'; context.lineJoin = 'round';
    const count = stroke.points.length / 2;
    const x = (at: number) => (stroke.points[at * 2] ?? 0) * width;
    const y = (at: number) => (stroke.points[at * 2 + 1] ?? 0) * height;
    if (count === 1) { context.beginPath(); context.arc(x(0), y(0), context.lineWidth / 2, 0, Math.PI * 2); context.fill(); return; }
    context.beginPath(); context.moveTo(x(from), y(from));
    for (let at = from + 1; at < count; at += 1) context.lineTo(x(at), y(at));
    context.stroke();
  }, []);
  const paint = useCallback(() => {
    const canvas = layer.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(canvas.clientWidth * scale), height = Math.round(canvas.clientHeight * scale);
    if (!width || !height) return;
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    context.clearRect(0, 0, width, height);
    for (const stroke of strokes) if (stroke.page === index) line(context, stroke);
    if (current.current) line(context, current.current);
  }, [index, line, strokes]);
  useEffect(() => {
    paint();
    const canvas = layer.current;
    if (!canvas) return;
    const watch = new ResizeObserver(paint);
    watch.observe(canvas);
    return () => watch.disconnect();
  }, [paint]);
  const place = (event: ReactPointerEvent<HTMLCanvasElement>) => { const box = event.currentTarget.getBoundingClientRect(); return inkPoint(event.clientX - box.left, event.clientY - box.top, box.width, box.height); };
  const down = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!pen || current.current || strokes.length >= INK_STROKES_MAX || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    current.current = { page: index, color, width: INK_WIDTH, points: place(event) };
    const context = event.currentTarget.getContext('2d');
    if (context) line(context, current.current);
  };
  const move = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const stroke = current.current;
    if (!stroke || stroke.points.length / 2 >= INK_POINTS_MAX) return;
    const [x, y] = place(event);
    const count = stroke.points.length / 2;
    if (stroke.points[count * 2 - 2] === x && stroke.points[count * 2 - 1] === y) return;
    stroke.points.push(x, y);
    const context = event.currentTarget.getContext('2d');
    if (context) line(context, stroke, count - 1);
  };
  const up = () => {
    const stroke = current.current;
    if (!stroke) return;
    current.current = null;
    onStrokes([...strokes, stroke]);
  };
  return <div className="exink-sheet" style={{ aspectRatio: String(sheet.ratio) }}>
    <img src={sheet.url} alt={label} draggable={false} decoding="async" />
    <canvas ref={layer} data-pen={pen || undefined} aria-label={label} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
  </div>;
}
