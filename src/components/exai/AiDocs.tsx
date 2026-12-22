import { useEffect, useMemo, useState } from 'react';
import { Download, Eye, FileSpreadsheet, FileText, Hand, Pencil, Presentation, Signature, Trash2, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { MessageResponse } from '@/components/ai-elements/message';
import { APP_AGENT } from '@/lib/exai-account';
import { DOC_NAME, DOC_SOURCE_MAX, aiDocs, docFileName, type AiDoc, type DocKind } from '@/lib/ex-doc';
import { INK_COLORS, type InkStroke } from '@/lib/ex-doc-ink';
import { AI_MARKDOWN } from './AiAnswerParts';
import { InkPages } from './DocInk';
import { GlassOverlay } from './GlassOverlay';
import type { Words } from './GuestAi';

const ICON: Record<DocKind, typeof FileText> = { pdf: FileText, docx: FileText, xlsx: FileSpreadsheet, pptx: Presentation };

/** The documents an answer wrote, each as a card that opens a preview with editing and the real download. */
export function AiDocs({ body, T }: { body: string; T: Words }) {
  const docs = useMemo(() => aiDocs(body), [body]);
  const [open, setOpen] = useState<number | null>(null);
  const shown = open === null ? null : docs[open] ?? null;
  if (!docs.length) return null;
  return <div className="exdoc-list">
    {docs.map((doc, index) => { const Icon = ICON[doc.kind]; return <button key={`${doc.kind}-${doc.title}-${index}`} type="button" className="exdoc-card" data-kind={doc.kind} onClick={() => setOpen(index)}>
      <span className="exdoc-mark"><Icon aria-hidden="true" /></span>
      <span className="exdoc-text"><strong>{doc.title}</strong><small>{DOC_NAME[doc.kind]} · {T('Apasă pentru a deschide', 'Нажми, чтобы открыть', 'Tap to open')}</small></span>
      <Eye aria-hidden="true" className="exdoc-eye" />
    </button>; })}
    {shown && <DocSheet key={open} doc={shown} T={T} onClose={() => setOpen(null)} />}
  </div>;
}

function DocSheet({ doc, T, onClose }: { doc: AiDoc; T: Words; onClose: () => void }) {
  // The person may correct the text before downloading; the change stays on this screen only.
  const [source, setSource] = useState(doc.source);
  const [draft, setDraft] = useState<string | null>(null);
  const [file, setFile] = useState<{ source: string; blob: Blob } | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let live = true;
    setFailed(false);
    // The file is prepared as soon as the preview opens, so the Download button answers at once.
    void import('@/lib/ex-doc-build').then(({ buildDoc }) => buildDoc({ ...doc, source })).then((blob) => { if (live) setFile({ source, blob }); }).catch((error: unknown) => { console.error('document build failed', error); if (live) setFailed(true); });
    return () => { live = false; };
  }, [doc, source]);
  const ready = file?.source === source ? file.blob : null;
  // Handwriting: the person writes or signs on the real pages with a finger; the signed copy is always a PDF.
  const inkable = doc.kind === 'pdf' || doc.kind === 'docx';
  const [pen, setPen] = useState(false);
  const [drag, setDrag] = useState(false);
  const [color, setColor] = useState<string>(INK_COLORS[0]);
  const [strokes, setStrokes] = useState<InkStroke[]>([]);
  const [paper, setPaper] = useState<{ source: string; blob: Blob } | null>(null);
  const [signed, setSigned] = useState<{ strokes: InkStroke[]; blob: Blob } | null>(null);
  const inked = pen || strokes.length > 0;
  useEffect(() => {
    if (!inked || doc.kind !== 'docx') return;
    let live = true;
    void import('@/lib/ex-doc-build').then(({ buildDoc }) => buildDoc({ ...doc, kind: 'pdf', source })).then((blob) => { if (live) setPaper({ source, blob }); }).catch((error: unknown) => { console.error('document pages failed', error); if (live) setFailed(true); });
    return () => { live = false; };
  }, [doc, source, inked]);
  const sheet = doc.kind === 'pdf' ? ready : paper?.source === source ? paper.blob : null;
  useEffect(() => {
    // The signed file is prepared as soon as the pen is put down, so Download answers at once.
    if (pen || !strokes.length || !sheet) return;
    let live = true;
    void import('@/lib/ex-doc-build').then(({ stampInk }) => stampInk(sheet, strokes)).then((blob) => { if (live) setSigned({ strokes, blob }); }).catch((error: unknown) => { console.error('document signing failed', error); if (live) setFailed(true); });
    return () => { live = false; };
  }, [pen, strokes, sheet]);
  const out = strokes.length ? (signed?.strokes === strokes ? signed.blob : null) : ready;
  const kind: DocKind = strokes.length ? 'pdf' : doc.kind;
  const name = docFileName(doc.title, kind);
  const problem = () => toast.error(T('Fișierul nu a putut fi salvat. Încearcă din nou.', 'Не удалось сохранить файл. Попробуй ещё раз.', 'The file could not be saved. Try again.'));
  const save = async () => {
    if (!out || saving) return;
    if (!navigator.userAgent.includes(APP_AGENT)) { const { deliverFile } = await import('@/lib/ex-doc-build'); void deliverFile(out, name).catch(problem); return; }
    // The EX AI app cannot save files itself: the file is kept for ten minutes and the phone browser downloads it.
    setSaving(true);
    try {
      const reply = await fetch('/api/ex-ai-account-doc', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/octet-stream', 'x-doc-kind': kind, 'x-file-name': encodeURIComponent(doc.title.slice(0, 60)) }, body: out });
      if (reply.status === 429) { toast.error(T('Ai descărcat destule documente azi. Încearcă mâine.', 'Сегодня скачано достаточно документов. Попробуй завтра.', 'You have downloaded enough documents today. Try again tomorrow.')); return; }
      const url = reply.ok ? (await reply.json() as { url?: unknown }).url : null;
      if (typeof url !== 'string') { problem(); return; }
      window.location.href = url;
    } catch { problem(); } finally { setSaving(false); }
  };
  const editing = draft !== null;
  return <GlassOverlay label={doc.title} closeLabel={T('Înapoi', 'Назад', 'Back')} onClose={onClose}
    tools={<>
      {inkable && !editing && <button type="button" className="exglass-btn" aria-pressed={pen} aria-label={pen ? T('Gata cu scrisul', 'Закончить писать', 'Finish writing') : T('Scrie sau semnează cu degetul', 'Писать или подписать пальцем', 'Write or sign with your finger')} onClick={() => { setDrag(false); setPen(!pen); }}><Signature /></button>}
      {!inked && <button type="button" className="exglass-btn" aria-pressed={editing} aria-label={editing ? T('Gata cu editarea', 'Закончить правку', 'Finish editing') : T('Editează textul', 'Править текст', 'Edit the text')} onClick={() => { if (editing) { const next = draft.trim(); if (next) setSource(next); setDraft(null); } else setDraft(source); }}><Pencil /></button>}
    </>}>
    {pen && <div className="exink-bar" role="toolbar" aria-label={T('Unelte de scris', 'Инструменты письма', 'Writing tools')}>
      {INK_COLORS.map((item, index) => <button key={item} type="button" className="exink-color" style={{ background: item }} aria-pressed={color === item && !drag} aria-label={[T('Negru', 'Чёрный', 'Black'), T('Albastru', 'Синий', 'Blue'), T('Roșu', 'Красный', 'Red')][index] ?? item} onClick={() => { setColor(item); setDrag(false); }} />)}
      <button type="button" className="exglass-btn" aria-pressed={drag} aria-label={T('Mișcă foaia', 'Двигать лист', 'Move the page')} onClick={() => setDrag(!drag)}><Hand /></button>
      <button type="button" className="exglass-btn" disabled={!strokes.length} aria-label={T('Șterge ultima linie', 'Убрать последнюю линию', 'Undo the last line')} onClick={() => setStrokes(strokes.slice(0, -1))}><Undo2 /></button>
      <button type="button" className="exglass-btn" disabled={!strokes.length} aria-label={T('Șterge tot scrisul', 'Стереть всё', 'Erase all writing')} onClick={() => setStrokes([])}><Trash2 /></button>
      <button type="button" className="exglass-pill exfb-main" onClick={() => setPen(false)}>{T('Gata', 'Готово', 'Done')}</button>
    </div>}
    <div className="exglass-body exdoc-body">
      {editing ? <textarea className="exdoc-edit" value={draft} maxLength={DOC_SOURCE_MAX} aria-label={T('Textul documentului', 'Текст документа', 'The document text')} onChange={(event) => setDraft(event.currentTarget.value)} />
        : inked ? (sheet ? <InkPages file={sheet} strokes={strokes} onStrokes={setStrokes} pen={pen && !drag} color={color} T={T} /> : <p className="exink-wait" role="status">{T('Se deschide foaia…', 'Лист открывается…', 'Opening the page…')}</p>)
        : <article className="exdoc-page"><h1>{doc.title}</h1><MessageResponse components={AI_MARKDOWN}>{source}</MessageResponse></article>}
    </div>
    <footer className="exdoc-bar">
      <small role="status">{failed ? T('Fișierul nu a putut fi pregătit.', 'Файл не удалось подготовить.', 'The file could not be prepared.') : editing ? T('Apasă creionul când ai terminat.', 'Нажми карандаш, когда закончишь.', 'Tap the pencil when you are done.') : pen ? (drag ? T('Mișcă foaia cu degetul, apoi alege o culoare ca să scrii.', 'Двигай лист пальцем, потом выбери цвет, чтобы писать.', 'Move the page with your finger, then pick a colour to write.') : T('Scrie sau semnează cu degetul pe foaie.', 'Пиши или подпишись пальцем на листе.', 'Write or sign on the page with your finger.')) : out ? `${DOC_NAME[kind]}${strokes.length ? ` · ${T('cu scrisul tău', 'с твоей записью', 'with your writing')}` : ''} · ${Math.max(1, Math.round(out.size / 1024))} KB` : T('Se pregătește fișierul…', 'Файл готовится…', 'Preparing the file…')}</small>
      <button type="button" className="exglass-pill exfb-main" disabled={!out || editing || pen || saving} onClick={() => void save()}><Download aria-hidden="true" />{saving ? T('Se salvează…', 'Сохранение…', 'Saving…') : T(`Descarcă ${DOC_NAME[kind]}`, `Скачать ${DOC_NAME[kind]}`, `Download ${DOC_NAME[kind]}`)}</button>
    </footer>
  </GlassOverlay>;
}
