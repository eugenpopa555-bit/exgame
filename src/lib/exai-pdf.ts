/** Shared online/offline PDF reader: one canvas at a time, no remote font or document requests. */
export async function mountPdf(root: HTMLElement, blob: Blob, T: (ro: string, ru: string, en: string) => string, workerSrc: string, signal?: AbortSignal) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
  const task = pdfjs.getDocument({ data: await blob.arrayBuffer(), useSystemFonts: true });
  const cancel = () => { void task.destroy(); }; signal?.addEventListener('abort', cancel, { once: true });
  const pdf = await task.promise;
  if (signal?.aborted) { await task.destroy(); return () => undefined; }
  let current = 1, zoom = 1, live = true, drawing = false;
  const toolbar = document.createElement('div'); toolbar.className = 'exmedia-pdf-tools';
  const canvas = document.createElement('canvas'); const paper = document.createElement('div'); paper.className = 'exmedia-pdf-paper'; paper.append(canvas);
  const status = document.createElement('span'); status.setAttribute('role', 'status');
  function btn(label: string, action: () => void) { const el = document.createElement('button'); el.type = 'button'; el.textContent = label; el.onclick = action; return el; }
  const prev = btn(T('Înapoi', 'Назад', 'Previous'), () => { if (!drawing && current > 1) { current--; void draw(); } });
  const next = btn(T('Înainte', 'Вперёд', 'Next'), () => { if (!drawing && current < pdf.numPages) { current++; void draw(); } });
  const minus = btn('−', () => { if (!drawing) { zoom = Math.max(.5, zoom - .25); void draw(); } }); minus.setAttribute('aria-label', T('Micșorează', 'Уменьшить', 'Zoom out'));
  const plus = btn('+', () => { if (!drawing) { zoom = Math.min(3, zoom + .25); void draw(); } }); plus.setAttribute('aria-label', T('Mărește', 'Увеличить', 'Zoom in'));
  const search = document.createElement('input'); search.type = 'search'; search.placeholder = T('Caută în PDF', 'Поиск в PDF', 'Search PDF'); search.setAttribute('aria-label', search.placeholder);
  let searching = false;
  const find = btn(T('Caută', 'Найти', 'Find'), () => { void (async () => {
    if (searching || drawing || !search.value.trim()) return; searching = true; find.disabled = true;
    try { const needle = search.value.trim().toLocaleLowerCase(); let found = false;
      for (let step = 1; step <= pdf.numPages && live; step++) {
        const n = ((current - 1 + step) % pdf.numPages) + 1;
        const page = await pdf.getPage(n); const text = await page.getTextContent();
        if (text.items.map((item) => 'str' in item ? item.str : '').join(' ').toLocaleLowerCase().includes(needle)) { current = n; found = true; await draw(); break; }
        page.cleanup();
      }
      if (!found && live) status.textContent = T('Text negăsit; un PDF scanat nu are text căutabil.', 'Текст не найден; скан без текста не поддерживает поиск.', 'Text not found; image-only scans have no searchable text.');
    } finally { searching = false; find.disabled = false; }
  })().catch(() => { status.textContent = T('Căutarea nu a reușit.', 'Поиск не выполнен.', 'Search failed.'); }); });
  toolbar.append(prev, status, next, minus, plus, search, find); const content = document.createElement('div'); content.append(toolbar, paper); root.append(content);
  async function draw() {
    if (!live || drawing) return; drawing = true; prev.disabled = next.disabled = plus.disabled = minus.disabled = true;
    try {
      const page = await pdf.getPage(current); if (!live) return;
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(2, Math.max(.3, (root.clientWidth || 700) / base.width)) * zoom;
      const viewport = page.getViewport({ scale }); const context = canvas.getContext('2d'); if (!context) throw new Error('Canvas unavailable');
      canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      if (live) status.textContent = `${current} / ${pdf.numPages} · ${Math.round(zoom * 100)}%`; page.cleanup();
    } finally { drawing = false; prev.disabled = current === 1; next.disabled = current === pdf.numPages; plus.disabled = minus.disabled = false; }
  }
  try { await draw(); } catch { await task.destroy(); throw new Error('PDF could not be opened'); }
  return () => { live = false; canvas.width = canvas.height = 0; signal?.removeEventListener('abort', cancel); void task.destroy(); content.remove(); };
}
