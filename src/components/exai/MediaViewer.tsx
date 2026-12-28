import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Maximize, Minus, Plus, X } from 'lucide-react';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import type { MediaFile } from '@/lib/exai-media';
import type { Words } from './GuestAi';
import { useBackClose } from '@/lib/back-stack';
export function MediaViewer({ file, url, blob, T, close, previous, next }: { file: MediaFile; url: string; blob: Blob | null; T: Words; close: () => void; previous?: () => void; next?: () => void }) {
  const surface = useRef<HTMLDivElement>(null), pdf = useRef<HTMLDivElement>(null);
  const [failure, setFailure] = useState(false), [text, setText] = useState('');
  const [zoom, setZoom] = useState(1), [pan, setPan] = useState({ x: 0, y: 0 });
  const points = useRef(new Map<number, { x: number; y: number }>()), distance = useRef(0), start = useRef<{ x: number; y: number } | null>(null);
  useBackClose(true, close);
  useEffect(() => {
    const controller = new AbortController();
    let live = true, clean: (() => void) | undefined; setFailure(false); setZoom(1); setPan({ x: 0, y: 0 });
    if (file.category === 'pdf' && blob && pdf.current) {
      const root = pdf.current;
      void import('@/lib/exai-pdf').then(({ mountPdf }) => mountPdf(root, blob, T, workerUrl, controller.signal)).then((stop) => { if (live) clean = stop; else stop(); }).catch(() => { if (live) setFailure(true); });
    }
    if (blob && file.category === 'documents' && file.mime.startsWith('application/vnd.openxmlformats')) void import('@/lib/exai-office').then(({ officePreview }) => officePreview(blob, file.mime)).then((value) => { if (live) setText(value); }).catch(() => { if (live) setFailure(true); });
    if (blob && file.mime.startsWith('text/')) void blob.text().then((value) => { if (live) setText(value.slice(0, 300000)); });
    return () => { live = false; controller.abort(); clean?.(); };
  }, [file.id, file.category, file.mime, blob, T]);
  return <div className="exmedia-viewer" role="dialog" aria-modal="true" aria-label={file.name} ref={surface}>
    <header><strong>{file.name}</strong><button type="button" aria-label={T('Ecran complet', 'Полный экран', 'Full screen')} onClick={() => { const el = surface.current; if (el?.requestFullscreen) void el.requestFullscreen().catch(() => setFailure(true)); else setZoom(1); }}><Maximize /></button><button type="button" aria-label={T('Închide fișierul', 'Закрыть файл', 'Close file')} onClick={close}><X /></button></header>
    {file.category === 'images' ? <>
      <div className="exmedia-photo" onDoubleClick={() => setZoom(zoom === 1 ? 2 : 1)}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); points.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); start.current = { x: e.clientX, y: e.clientY }; distance.current = 0; }}
        onPointerMove={(e) => {
          const old = points.current.get(e.pointerId); if (!old) return; points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          const [a, b] = [...points.current.values()];
          if (a && b) { const d = Math.hypot(a.x - b.x, a.y - b.y); if (distance.current) setZoom((z) => Math.max(1, Math.min(5, z * d / distance.current))); distance.current = d; }
          else if (zoom > 1) setPan((p) => ({ x: p.x + e.clientX - old.x, y: p.y + e.clientY - old.y }));
        }}
        onPointerUp={(e) => { const single = points.current.size === 1; points.current.delete(e.pointerId); distance.current = 0; if (single && zoom === 1 && start.current && Math.abs(e.clientX - start.current.x) > 65) { if (e.clientX < start.current.x) next?.(); else previous?.(); } start.current = null; }}
        onPointerCancel={(e) => { points.current.delete(e.pointerId); distance.current = 0; start.current = null; }}>
        <img src={url} alt={file.name} draggable={false} style={{ transform: `translate(${pan.x}px,${pan.y}px) scale(${zoom})` }} onError={() => setFailure(true)} />
      </div>
      <footer>{previous && <button type="button" aria-label={T('Fotografia precedentă', 'Предыдущее фото', 'Previous photo')} onClick={previous}><ArrowLeft /></button>}<button type="button" aria-label={T('Micșorează fotografia', 'Уменьшить фото', 'Zoom photo out')} onClick={() => { setZoom(Math.max(1, zoom - .5)); setPan({ x: 0, y: 0 }); }}><Minus /></button><span>{Math.round(zoom * 100)}%</span><button type="button" aria-label={T('Mărește fotografia', 'Увеличить фото', 'Zoom photo in')} onClick={() => setZoom(Math.min(5, zoom + .5))}><Plus /></button>{next && <button type="button" aria-label={T('Fotografia următoare', 'Следующее фото', 'Next photo')} onClick={next}><ArrowRight /></button>}</footer>
    </> : file.category === 'videos' ? <video key={url} src={url} controls playsInline preload="metadata" onError={() => setFailure(true)} />
      : file.category === 'audio' ? <div className="exmedia-audio"><strong>{file.name}</strong><audio key={url} src={url} controls preload="metadata" onError={() => setFailure(true)} /></div>
      : file.category === 'pdf' ? <div className="exmedia-pdf" ref={pdf}>{!blob && T('Se deschide PDF-ul…', 'Открытие PDF…', 'Opening PDF…')}</div>
      : (file.mime.startsWith('text/') || file.mime.startsWith('application/vnd.openxmlformats')) ? <pre>{text}</pre>
      : <div className="exmedia-unsupported">{T('Acest format se păstrează în original. Descarcă-l pentru a-l deschide într-o aplicație compatibilă.', 'Формат сохранён в оригинале. Скачай для открытия в совместимом приложении.', 'This format is preserved unchanged. Download it to open in a compatible app.')}</div>}
    {failure && <p role="alert">{T('Fișierul nu poate fi afișat. Încearcă descărcarea originalului.', 'Не удалось открыть файл. Попробуй скачать оригинал.', 'Cannot display the file. Try downloading the original.')}</p>}
  </div>;
}
