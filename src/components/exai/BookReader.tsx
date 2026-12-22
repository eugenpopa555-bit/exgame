import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Bookmark, ChevronLeft, ChevronRight, List, Maximize2, Minimize2, Pause, Search, Volume2 } from 'lucide-react';
import { BOOK_ASK_MAX, BOOK_MARKS_MAX, BOOK_NOTE_MAX, bookChapters, bookVoiceLang, searchBook, type BookInfo, type BookMark, type BookNote } from '@/lib/ex-books';
import { exaiBookAsk, exaiBookSave, exaiBookState } from '@/lib/exai-books.functions';
import { GlassOverlay } from './GlassOverlay';
import type { Words } from './GuestAi';

const GAP = 48;
const SIZES = [15, 17, 19, 21, 24, 27];
const THEMES = ['light', 'sepia', 'dark'] as const;
type Theme = (typeof THEMES)[number];
const RATES = [0.8, 1, 1.25, 1.5];
type Panel = 'toc' | 'marks' | 'notes' | 'search';
type Sheet = { kind: 'translate' | 'explain'; quote: string; text: string | null; error: string | null } | { kind: 'note'; quote: string; para: number };
const stored = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const keep = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* The choice holds until the reader closes. */ } };
/** Speech engines stop on long passages, so a paragraph is spoken sentence by sentence. */
const sentences = (text: string) => text.match(/[^.!?…]+[.!?…]*["”»']?\s*/g)?.flatMap((part) => (part.length > 240 ? part.match(/.{1,240}(?:\s|$)/g) ?? [part] : [part])) ?? [text];

/**
 * The book reader inside the EX AI chat: the whole text of a free Project Gutenberg book laid out
 * in pages, with chapters, search, bookmarks, notes, translation and explanation of a selected
 * passage, reading aloud and the place kept in the reader's EX AI account.
 */
export default function BookReader({ book, id, T, ui, onClose }: { book: BookInfo; id: number; T: Words; ui: 'ro' | 'ru' | 'en'; onClose: () => void }) {
  const loadState = useServerFn(exaiBookState), saveState = useServerFn(exaiBookSave), askAi = useServerFn(exaiBookAsk);
  const source = useQuery({ queryKey: ['exai-book-text', id], staleTime: Infinity, gcTime: 10 * 60_000, retry: 1, queryFn: async ({ signal }) => { const reply = await fetch(`/api/ex-ai-book-text?id=${id}`, { signal, credentials: 'same-origin' }); if (!reply.ok) throw new Error('text'); return reply.text(); } });
  const saved = useQuery({ queryKey: ['exai-book-state', id], staleTime: 0, gcTime: 0, retry: 1, queryFn: async () => (await loadState({ data: { id } })).state });
  const chapters = useMemo(() => (source.data ? bookChapters(source.data) : []), [source.data]);

  const [chapter, setChapter] = useState(0);
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(1);
  const [tick, setTick] = useState(0);
  const [ready, setReady] = useState(false);
  const [marks, setMarks] = useState<BookMark[]>([]);
  const [notes, setNotes] = useState<BookNote[]>([]);
  const [size, setSize] = useState(2);
  const [theme, setTheme] = useState<Theme>('light');
  const [big, setBig] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [query, setQuery] = useState('');
  const [pick, setPick] = useState<{ text: string; para: number } | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [draft, setDraft] = useState('');
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [turn, setTurn] = useState<{ dir: 'next' | 'prev'; key: number } | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [canSpeak, setCanSpeak] = useState(false);
  const [rate, setRate] = useState(1);
  const frame = useRef<HTMLDivElement>(null);
  const flow = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  /** The paragraph the reader is at: it survives a new text size, a turned phone and a closed book. -1 is the chapter heading. */
  const anchor = useRef<number | 'end'>(0);
  const voice = useRef(0);
  const swipe = useRef<{ x: number; moved: boolean } | null>(null);
  const latest = useRef({ chapter: 0, marks, notes, dirty: false });
  latest.current.chapter = chapter; latest.current.marks = marks; latest.current.notes = notes;

  useEffect(() => {
    const kept = stored('exai-book-size'), s = Number(kept); if (kept && Number.isInteger(s) && s >= 0 && s < SIZES.length) setSize(s);
    const t = stored('exai-book-theme'); if (t === 'sepia' || t === 'dark') setTheme(t);
    setCanSpeak(typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance !== 'undefined');
  }, []);

  // The saved place is applied once, when both the text and the place have arrived.
  useEffect(() => {
    if (ready || !chapters.length || saved.isPending) return;
    const state = saved.data;
    if (state) { anchor.current = state.para; setChapter(Math.min(state.chapter, chapters.length - 1)); setMarks(state.marks); setNotes(state.notes); }
    setReady(true);
  }, [ready, chapters.length, saved.isPending, saved.data]);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [ready]);

  const step = box.w + GAP;
  useLayoutEffect(() => {
    const el = flow.current;
    if (!el || !box.w || !box.h) return;
    const count = Math.max(1, Math.round((el.scrollWidth + GAP) / step));
    let at = 0;
    if (anchor.current === 'end') at = count - 1;
    else if (anchor.current > 0) { const para = el.querySelector<HTMLElement>(`[data-i="${anchor.current}"]`); if (para) at = Math.floor((para.offsetLeft + 1) / step); }
    setPages(count); setPage(Math.min(at, count - 1));
  }, [chapter, size, box.w, box.h, step, tick, ready]);

  const persist = useCallback(() => {
    const now = latest.current;
    if (!now.dirty) return;
    now.dirty = false;
    void saveState({ data: { id, title: book.title.slice(0, 160), state: { chapter: now.chapter, para: anchor.current === 'end' ? 0 : Math.max(0, anchor.current), marks: now.marks, notes: now.notes } } }).catch(() => { now.dirty = true; });
  }, [id, book.title, saveState]);
  const touch = useCallback(() => { latest.current.dirty = true; }, []);
  useEffect(() => { if (!ready) return; const timer = window.setTimeout(persist, 1500); return () => window.clearTimeout(timer); }, [ready, chapter, page, marks, notes, persist]);
  useEffect(() => () => persist(), [persist]);

  /** The first paragraph that starts on a page. */
  const firstOn = (target: number) => {
    const el = flow.current;
    if (!el) return 0;
    for (const para of el.querySelectorAll<HTMLElement>('[data-i]')) if (para.offsetLeft >= target * step - 1) return Number(para.dataset['i']);
    return anchor.current === 'end' ? 0 : anchor.current;
  };
  const flip = (dir: 'next' | 'prev') => setTurn({ dir, key: Date.now() });
  const next = useCallback(() => {
    if (page < pages - 1) { anchor.current = firstOn(page + 1); setPage(page + 1); flip('next'); touch(); }
    else if (chapter < chapters.length - 1) { anchor.current = -1; setChapter(chapter + 1); flip('next'); touch(); }
  }, [page, pages, chapter, chapters.length, step]); // eslint-disable-line react-hooks/exhaustive-deps
  const prev = useCallback(() => {
    if (page > 0) { anchor.current = page - 1 === 0 ? -1 : firstOn(page - 1); setPage(page - 1); flip('prev'); touch(); }
    else if (chapter > 0) { anchor.current = 'end'; setChapter(chapter - 1); flip('prev'); touch(); }
  }, [page, chapter, step]); // eslint-disable-line react-hooks/exhaustive-deps
  const jump = useCallback((toChapter: number, para: number) => { anchor.current = para; setChapter(toChapter); setTick((n) => n + 1); setPanel(null); touch(); }, [touch]);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if (event.key === 'ArrowRight' || event.key === 'PageDown') next(); else if (event.key === 'ArrowLeft' || event.key === 'PageUp') prev();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [next, prev]);

  useEffect(() => {
    const read = () => {
      const selection = document.getSelection();
      const el = flow.current;
      if (!selection || selection.isCollapsed || !el || !selection.anchorNode || !el.contains(selection.anchorNode)) { setPick(null); return; }
      const text = selection.toString().replace(/\s+/g, ' ').trim().slice(0, BOOK_ASK_MAX);
      const para = (selection.anchorNode instanceof Element ? selection.anchorNode : selection.anchorNode.parentElement)?.closest<HTMLElement>('[data-i]');
      setPick(text.length > 1 ? { text, para: Number(para?.dataset['i'] ?? 0) } : null);
    };
    document.addEventListener('selectionchange', read);
    return () => document.removeEventListener('selectionchange', read);
  }, []);

  const stopVoice = useCallback(() => { voice.current++; try { window.speechSynthesis.cancel(); } catch { /* Nothing was speaking. */ } setSpeaking(false); }, []);
  useEffect(() => () => { voice.current++; try { window.speechSynthesis?.cancel(); } catch { /* Nothing was speaking. */ } }, []);
  const speak = () => {
    if (speaking) { stopVoice(); return; }
    const token = ++voice.current;
    const start = anchor.current === 'end' ? 0 : Math.max(0, firstOn(page));
    setSpeaking(true);
    const lang = bookVoiceLang(chapters[chapter]?.paras.slice(0, 6).join(' ') ?? '');
    const run = (c: number, p: number) => {
      const paras = chapters[c]?.paras;
      if (token !== voice.current || !paras) { if (token === voice.current) setSpeaking(false); return; }
      if (p >= paras.length) { run(c + 1, 0); return; }
      anchor.current = p; setChapter(c); setTick((n) => n + 1); touch();
      const parts = sentences(paras[p]!);
      const say = (at: number) => {
        if (token !== voice.current) return;
        if (at >= parts.length) { run(c, p + 1); return; }
        const line = new SpeechSynthesisUtterance(parts[at]!);
        line.lang = lang; line.rate = rate;
        line.onend = () => say(at + 1);
        line.onerror = () => { if (token === voice.current) setSpeaking(false); };
        window.speechSynthesis.speak(line);
      };
      say(0);
    };
    run(chapter, start);
  };

  const ask = async (kind: 'translate' | 'explain') => {
    if (!pick) return;
    const quote = pick.text;
    setSheet({ kind, quote, text: null, error: null });
    document.getSelection()?.removeAllRanges();
    const problem = (code: string) => setSheet({ kind, quote, text: null, error: code === 'limit' ? T('Ai ajuns la limita de azi. Revino mâine.', 'Лимит на сегодня исчерпан. Возвращайся завтра.', 'You reached today’s limit. Come back tomorrow.') : code === 'credits' ? T('EX AI este în pauză acum.', 'EX AI сейчас на паузе.', 'EX AI is paused right now.') : T('Nu a reușit. Încearcă din nou.', 'Не получилось. Попробуй ещё раз.', 'That did not work. Try again.') });
    try { const reply = await askAi({ data: { kind, text: quote, book: book.title.slice(0, 160), lang: ui } }); if ('error' in reply) problem(reply.error); else setSheet({ kind, quote, text: reply.text, error: null }); }
    catch { problem('failed'); }
  };
  const here = () => (anchor.current === 'end' ? 0 : Math.max(0, firstOn(page)));
  const marked = marks.some((mark) => mark.chapter === chapter && mark.para === here());
  const toggleMark = () => {
    const para = here();
    setMarks((old) => (old.some((m) => m.chapter === chapter && m.para === para) ? old.filter((m) => !(m.chapter === chapter && m.para === para)) : [...old, { chapter, para, label: (chapters[chapter]?.paras[para] ?? '').slice(0, 90) }].slice(-BOOK_MARKS_MAX)));
    touch();
  };
  const saveNote = () => {
    if (sheet?.kind !== 'note' || !draft.trim()) return;
    setNotes((old) => [...old, { chapter, para: sheet.para, quote: sheet.quote.slice(0, 200), text: draft.trim().slice(0, BOOK_NOTE_MAX) }].slice(-BOOK_MARKS_MAX));
    setSheet(null); setDraft(''); touch();
  };
  const setBigger = (value: boolean) => {
    setBig(value);
    try { if (value) void root.current?.requestFullscreen?.().catch(() => undefined); else if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); } catch { /* The window still grows inside the page. */ }
  };

  const down = (event: ReactPointerEvent<HTMLDivElement>) => { swipe.current = { x: event.clientX, moved: false }; };
  const up = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = swipe.current; swipe.current = null;
    if (!start || !document.getSelection()?.isCollapsed) return;
    const dx = event.clientX - start.x;
    if (Math.abs(dx) > 48) { if (dx < 0) next(); else prev(); return; }
    if (Math.abs(dx) > 8) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const at = (event.clientX - rect.left) / rect.width;
    if (at < 0.28) prev(); else if (at > 0.72) next();
  };

  const hits = useMemo(() => (panel === 'search' ? searchBook(chapters, query) : []), [panel, chapters, query]);
  const current = chapters[chapter];
  const name = (index: number) => chapters[index]?.title || (index === 0 ? T('Început', 'Начало', 'Beginning') : `${T('Partea', 'Часть', 'Part')} ${index + 1}`);
  const closeLabel = T('Închide', 'Закрыть', 'Close');
  const tools = <>
    <button type="button" className="exglass-btn" aria-label={T('Cuprins, semne, notițe', 'Оглавление, закладки, заметки', 'Contents, bookmarks, notes')} aria-expanded={panel !== null && panel !== 'search'} onClick={() => setPanel(panel && panel !== 'search' ? null : 'toc')}><List /></button>
    <button type="button" className="exglass-btn" aria-label={T('Caută în carte', 'Поиск по книге', 'Search the book')} aria-expanded={panel === 'search'} onClick={() => setPanel(panel === 'search' ? null : 'search')}><Search /></button>
    <button type="button" className="exglass-btn" aria-pressed={marked} aria-label={marked ? T('Scoate semnul de carte', 'Убрать закладку', 'Remove the bookmark') : T('Pune semn de carte', 'Поставить закладку', 'Add a bookmark')} onClick={toggleMark}><Bookmark fill={marked ? 'currentColor' : 'none'} /></button>
    <button type="button" className="exglass-btn exbook-wide-only" aria-label={big ? T('Ieși din ecran complet', 'Выйти из полного экрана', 'Leave full screen') : T('Ecran complet', 'Полный экран', 'Full screen')} onClick={() => setBigger(!big)}>{big ? <Minimize2 /> : <Maximize2 />}</button>
  </>;

  return <GlassOverlay label={book.title} closeLabel={closeLabel} onClose={() => { stopVoice(); if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); onClose(); }} tools={tools} big={big}>
    <div ref={root} className="exbook" data-theme={theme} style={{ fontSize: SIZES[size] }}>
      {source.isError ? <p className="exglass-note" role="alert">{T('Cartea nu s-a încărcat. Verifică internetul și încearcă din nou.', 'Книга не загрузилась. Проверь интернет и попробуй снова.', 'The book did not load. Check your connection and try again.')}</p>
        : !ready || !current ? <p className="exglass-note" aria-busy="true">{T('Se deschide cartea…', 'Книга открывается…', 'Opening the book…')}</p>
        : <>
          <div ref={frame} className="exbook-frame" onPointerDown={down} onPointerUp={up} onPointerCancel={() => { swipe.current = null; }}>
            <div ref={flow} className="exbook-flow" lang={bookVoiceLang(current.paras.slice(0, 4).join(' ')).slice(0, 2)} style={{ columnWidth: box.w || undefined, columnGap: GAP, height: box.h || undefined, transform: `translateX(${-page * step}px)` }}>
              {current.title && <h2>{current.title}</h2>}
              {current.paras.map((para, index) => <p key={index} data-i={index} data-note={notes.some((n) => n.chapter === chapter && n.para === index) || undefined}>{para}</p>)}
            </div>
            {turn && <span key={turn.key} className="exbook-leaf" data-dir={turn.dir} aria-hidden="true" />}
          </div>
          {pick && !sheet && <div className="exbook-pick" role="toolbar" aria-label={T('Textul ales', 'Выделенный текст', 'Selected text')} onPointerDown={(event) => event.preventDefault()}>
            <button type="button" onClick={() => void ask('translate')}>{T('Tradu', 'Перевести', 'Translate')}</button>
            <button type="button" onClick={() => void ask('explain')}>{T('Explică', 'Объяснить', 'Explain')}</button>
            <button type="button" onClick={() => { setDraft(''); setSheet({ kind: 'note', quote: pick.text, para: pick.para }); document.getSelection()?.removeAllRanges(); }}>{T('Notiță', 'Заметка', 'Note')}</button>
          </div>}
          <footer className="exbook-bar">
            <button type="button" className="exglass-btn" aria-label={T('Pagina dinainte', 'Предыдущая страница', 'Previous page')} disabled={chapter === 0 && page === 0} onClick={prev}><ChevronLeft /></button>
            <span className="exbook-place" aria-live="polite"><strong>{name(chapter)}</strong><small>{T('Pagina', 'Страница', 'Page')} {page + 1} / {pages} · {chapter + 1} / {chapters.length}</small></span>
            <button type="button" className="exglass-btn" aria-label={T('Pagina următoare', 'Следующая страница', 'Next page')} disabled={chapter >= chapters.length - 1 && page >= pages - 1} onClick={next}><ChevronRight /></button>
            <div className="exbook-keys">
            <button type="button" className="exglass-pill" aria-label={T('Text mai mic', 'Текст меньше', 'Smaller text')} disabled={size === 0} onClick={() => { const to = size - 1; setSize(to); keep('exai-book-size', String(to)); }}>A−</button>
            <button type="button" className="exglass-pill" aria-label={T('Text mai mare', 'Текст больше', 'Larger text')} disabled={size >= SIZES.length - 1} onClick={() => { const to = size + 1; setSize(to); keep('exai-book-size', String(to)); }}>A+</button>
            <button type="button" className="exglass-pill" aria-label={T('Schimbă culoarea paginii', 'Сменить цвет страницы', 'Change the page colour')} onClick={() => { const to = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length] ?? 'light'; setTheme(to); keep('exai-book-theme', to); }}>{theme === 'light' ? T('Luminos', 'Светлая', 'Light') : theme === 'sepia' ? 'Sepia' : T('Întunecat', 'Тёмная', 'Dark')}</button>
            {canSpeak && <><button type="button" className="exglass-btn" aria-pressed={speaking} aria-label={speaking ? T('Oprește citirea', 'Остановить чтение', 'Stop reading aloud') : T('Citește cu voce', 'Читать вслух', 'Read aloud')} onClick={speak}>{speaking ? <Pause /> : <Volume2 />}</button>
              <button type="button" className="exglass-pill" aria-label={T('Viteza vocii', 'Скорость голоса', 'Voice speed')} disabled={speaking} onClick={() => setRate(RATES[(RATES.indexOf(rate) + 1) % RATES.length] ?? 1)}>{rate}×</button></>}
            </div>
          </footer>
          {panel && <aside className="exbook-panel" aria-label={T('Cuprins și căutare', 'Оглавление и поиск', 'Contents and search')}>
            {panel === 'search' ? <>
              <input className="exbook-find" autoFocus value={query} placeholder={T('Caută în carte', 'Поиск по книге', 'Search the book')} aria-label={T('Caută în carte', 'Поиск по книге', 'Search the book')} onChange={(e) => setQuery(e.currentTarget.value)} />
              <ul>{hits.map((hit) => <li key={`${hit.chapter}-${hit.para}`}><button type="button" onClick={() => jump(hit.chapter, hit.para)}><strong>{name(hit.chapter)}</strong><span>{hit.snippet}</span></button></li>)}</ul>
              {query.trim().length > 1 && !hits.length && <p className="exglass-note">{T('Nimic găsit.', 'Ничего не найдено.', 'Nothing found.')}</p>}
            </> : <>
              <div className="exbook-tabs" role="tablist">
                {(['toc', 'marks', 'notes'] as const).map((tab) => <button key={tab} type="button" role="tab" aria-selected={panel === tab} onClick={() => setPanel(tab)}>{tab === 'toc' ? T('Cuprins', 'Оглавление', 'Contents') : tab === 'marks' ? T('Semne', 'Закладки', 'Bookmarks') : T('Notițe', 'Заметки', 'Notes')}</button>)}
              </div>
              {panel === 'toc' && <ul>{chapters.map((_, index) => <li key={index}><button type="button" aria-current={index === chapter} onClick={() => jump(index, -1)}><strong>{name(index)}</strong></button></li>)}</ul>}
              {panel === 'marks' && (marks.length ? <ul>{marks.map((mark) => <li key={`${mark.chapter}-${mark.para}`}><button type="button" onClick={() => jump(mark.chapter, mark.para)}><strong>{name(mark.chapter)}</strong><span>{mark.label}</span></button></li>)}</ul> : <p className="exglass-note">{T('Apasă semnul de sus ca să ții minte o pagină.', 'Нажми на закладку вверху, чтобы запомнить страницу.', 'Tap the bookmark at the top to remember a page.')}</p>)}
              {panel === 'notes' && <>
                <button type="button" className="exglass-pill" onClick={() => { setDraft(''); setSheet({ kind: 'note', quote: '', para: here() }); setPanel(null); }}>{T('Notiță la pagina aceasta', 'Заметка к этой странице', 'A note for this page')}</button>
                {notes.length ? <ul>{notes.map((note, index) => <li key={index} className="exbook-note"><button type="button" onClick={() => jump(note.chapter, note.para)}><strong>{name(note.chapter)}</strong>{note.quote && <em>„{note.quote}”</em>}<span>{note.text}</span></button><button type="button" className="exbook-note-x" aria-label={T('Șterge notița', 'Удалить заметку', 'Delete the note')} onClick={() => { setNotes((old) => old.filter((_, at) => at !== index)); touch(); }}>×</button></li>)}</ul> : <p className="exglass-note">{T('Alege un text din carte și apasă Notiță.', 'Выдели текст в книге и нажми «Заметка».', 'Select a passage in the book and tap Note.')}</p>}
              </>}
            </>}
          </aside>}
          {sheet && <div className="exbook-sheet" role="dialog" aria-label={sheet.kind === 'note' ? T('Notiță', 'Заметка', 'Note') : sheet.kind === 'translate' ? T('Traducere', 'Перевод', 'Translation') : T('Explicație', 'Объяснение', 'Explanation')}>
            {sheet.quote && <em>„{sheet.quote.slice(0, 220)}{sheet.quote.length > 220 ? '…' : ''}”</em>}
            {sheet.kind === 'note' ? <>
              <textarea autoFocus value={draft} maxLength={BOOK_NOTE_MAX} rows={3} placeholder={T('Scrie notița', 'Напиши заметку', 'Write the note')} aria-label={T('Notiță', 'Заметка', 'Note')} onChange={(e) => setDraft(e.currentTarget.value)} />
              <div className="exbook-sheet-keys"><button type="button" className="exglass-pill" onClick={() => setSheet(null)}>{T('Renunță', 'Отмена', 'Cancel')}</button><button type="button" className="exglass-pill" data-main="true" disabled={!draft.trim()} onClick={saveNote}>{T('Salvează', 'Сохранить', 'Save')}</button></div>
            </> : <>
              <p aria-live="polite" role={sheet.error ? 'alert' : undefined}>{sheet.error ?? sheet.text ?? T('EX AI lucrează…', 'EX AI работает…', 'EX AI is working…')}</p>
              <div className="exbook-sheet-keys"><button type="button" className="exglass-pill" onClick={() => setSheet(null)}>{closeLabel}</button></div>
            </>}
          </div>}
        </>}
      <a className="exglass-credit" href={`https://www.gutenberg.org/ebooks/${id}`} target="_blank" rel="noopener noreferrer">{T('Text liber de la Project Gutenberg', 'Свободный текст Project Gutenberg', 'Free text from Project Gutenberg')}</a>
    </div>
  </GlassOverlay>;
}
