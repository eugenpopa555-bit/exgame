import { useEffect, useMemo, useState } from 'react';
import { Download, Eye, FileSpreadsheet, FileText, Pencil, Presentation } from 'lucide-react';
import { toast } from 'sonner';
import { MessageResponse } from '@/components/ai-elements/message';
import { APP_AGENT } from '@/lib/exai-account';
import { DOC_NAME, DOC_SOURCE_MAX, aiDocs, docFileName, type AiDoc, type DocKind } from '@/lib/ex-doc';
import { AI_MARKDOWN } from './AiAnswerParts';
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
  const name = docFileName(doc.title, doc.kind);
  const problem = () => toast.error(T('Fișierul nu a putut fi salvat. Încearcă din nou.', 'Не удалось сохранить файл. Попробуй ещё раз.', 'The file could not be saved. Try again.'));
  const save = async () => {
    if (!ready || saving) return;
    if (!navigator.userAgent.includes(APP_AGENT)) { const { deliverFile } = await import('@/lib/ex-doc-build'); void deliverFile(ready, name).catch(problem); return; }
    // The EX AI app cannot save files itself: the file is kept for ten minutes and the phone browser downloads it.
    setSaving(true);
    try {
      const reply = await fetch('/api/ex-ai-account-doc', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/octet-stream', 'x-doc-kind': doc.kind, 'x-file-name': encodeURIComponent(doc.title.slice(0, 60)) }, body: ready });
      if (reply.status === 429) { toast.error(T('Ai descărcat destule documente azi. Încearcă mâine.', 'Сегодня скачано достаточно документов. Попробуй завтра.', 'You have downloaded enough documents today. Try again tomorrow.')); return; }
      const url = reply.ok ? (await reply.json() as { url?: unknown }).url : null;
      if (typeof url !== 'string') { problem(); return; }
      window.location.href = url;
    } catch { problem(); } finally { setSaving(false); }
  };
  const editing = draft !== null;
  return <GlassOverlay label={doc.title} closeLabel={T('Înapoi', 'Назад', 'Back')} onClose={onClose}
    tools={<button type="button" className="exglass-btn" aria-pressed={editing} aria-label={editing ? T('Gata cu editarea', 'Закончить правку', 'Finish editing') : T('Editează textul', 'Править текст', 'Edit the text')} onClick={() => { if (editing) { const next = draft.trim(); if (next) setSource(next); setDraft(null); } else setDraft(source); }}><Pencil /></button>}>
    <div className="exglass-body exdoc-body">
      {editing ? <textarea className="exdoc-edit" value={draft} maxLength={DOC_SOURCE_MAX} aria-label={T('Textul documentului', 'Текст документа', 'The document text')} onChange={(event) => setDraft(event.currentTarget.value)} />
        : <article className="exdoc-page"><h1>{doc.title}</h1><MessageResponse components={AI_MARKDOWN}>{source}</MessageResponse></article>}
    </div>
    <footer className="exdoc-bar">
      <small role="status">{failed ? T('Fișierul nu a putut fi pregătit.', 'Файл не удалось подготовить.', 'The file could not be prepared.') : editing ? T('Apasă creionul când ai terminat.', 'Нажми карандаш, когда закончишь.', 'Tap the pencil when you are done.') : ready ? `${DOC_NAME[doc.kind]} · ${Math.max(1, Math.round(ready.size / 1024))} KB` : T('Se pregătește fișierul…', 'Файл готовится…', 'Preparing the file…')}</small>
      <button type="button" className="exglass-pill exfb-main" disabled={!ready || editing || saving} onClick={() => void save()}><Download aria-hidden="true" />{saving ? T('Se salvează…', 'Сохранение…', 'Saving…') : T(`Descarcă ${DOC_NAME[doc.kind]}`, `Скачать ${DOC_NAME[doc.kind]}`, `Download ${DOC_NAME[doc.kind]}`)}</button>
    </footer>
  </GlassOverlay>;
}
