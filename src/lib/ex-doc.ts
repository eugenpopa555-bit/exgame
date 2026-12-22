/**
 * Documents EX AI writes in an answer. The answer carries each one between a `:::doc <kind> <title>`
 * line and a `:::` line, as plain Markdown; the app turns it into a card with a preview and builds the
 * real file on the phone when the person downloads it.
 */
export const DOC_KINDS = ['pdf', 'docx', 'xlsx', 'pptx'] as const;
export type DocKind = (typeof DOC_KINDS)[number];
export type AiDoc = { kind: DocKind; title: string; source: string };
export const DOC_MAX = 2;
export const DOC_SOURCE_MAX = 60_000;
export const DOC_FILE_MAX = 6 * 1024 * 1024;
export const DOC_STORE_DAILY = 30;
export const DOC_MIME: Record<DocKind, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};
export const DOC_NAME: Record<DocKind, string> = { pdf: 'PDF', docx: 'Word', xlsx: 'Excel', pptx: 'PowerPoint' };
export const isDocKind = (value: unknown): value is DocKind => typeof value === 'string' && (DOC_KINDS as readonly string[]).includes(value);

const OPEN = /^:::doc[ \t]+(pdf|docx|xlsx|pptx)[ \t]+(.{1,160})$/i;
const CLOSE = /^:::(?:end)?$/i;

function scan(body: string) {
  const docs: AiDoc[] = [];
  const shown: string[] = [];
  let open: { kind: DocKind; title: string; lines: string[] } | null = null;
  for (const line of body.split('\n')) {
    const trimmed = line.trim();
    if (open) {
      if (CLOSE.test(trimmed)) { docs.push({ kind: open.kind, title: open.title, source: open.lines.join('\n').trim().slice(0, DOC_SOURCE_MAX) }); open = null; }
      else open.lines.push(line);
      continue;
    }
    const start = OPEN.exec(trimmed);
    if (start && isDocKind(start[1]?.toLowerCase())) open = { kind: start[1]!.toLowerCase() as DocKind, title: docPlain(start[2] ?? '').slice(0, 120) || 'Document', lines: [] };
    else shown.push(line);
  }
  return { docs: docs.filter((doc) => doc.source).slice(0, DOC_MAX), shown: shown.join('\n'), writing: open !== null };
}

/** The finished documents of an answer; one still being written is not shown yet. */
export const aiDocs = (body: string): AiDoc[] => scan(body).docs;
/** The answer without its document blocks, which the app draws as cards instead. */
export const docShownBody = (body: string): string => (body.includes(':::doc') ? scan(body).shown.replace(/\n{3,}/g, '\n\n').trim() : body);
/** True while an answer that is still arriving has an unfinished document. */
export const docWriting = (body: string): boolean => body.includes(':::doc') && scan(body).writing;

export type DocRun = { text: string; bold: boolean };
export type DocBlock =
  | { t: 'heading'; level: number; text: string }
  | { t: 'para'; text: string }
  | { t: 'list'; ordered: boolean; items: string[] }
  | { t: 'table'; rows: string[][] }
  | { t: 'break' };

const clean = (text: string) => text
  .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
  .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '$1 ($2)')
  .replace(/`+/g, '')
  .replace(/(^|[\s(])[*_](?=\S)([^*_\n]+?)[*_](?=$|[\s).,;:!?])/g, '$1$2');

/** A line as bold and regular pieces; other Markdown marks are dropped. */
export function docInline(text: string): DocRun[] {
  const runs: DocRun[] = [];
  clean(text).split(/\*\*|__/).forEach((part, index) => { if (part) runs.push({ text: part, bold: index % 2 === 1 }); });
  return runs;
}
export const docPlain = (text: string): string => docInline(text).map((run) => run.text).join('').replace(/\s+/g, ' ').trim();

const cells = (line: string) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map((cell) => docPlain(cell.replace(/\\\|/g, '|')));
const DIVIDER = /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/;
const ITEM = /^\s*(?:[-*+•]|(\d{1,3})[.)])\s+(.*)$/;

/** Reads the simple Markdown of a document into headings, paragraphs, lists and tables. */
export function docBlocks(source: string): DocBlock[] {
  const lines = source.replace(/\r/g, '').split('\n');
  const blocks: DocBlock[] = [];
  let at = 0;
  while (at < lines.length) {
    const line = lines[at] ?? '';
    const trimmed = line.trim();
    if (!trimmed || /^```/.test(trimmed)) { at++; continue; }
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) { blocks.push({ t: 'break' }); at++; continue; }
    const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (heading) { blocks.push({ t: 'heading', level: heading[1]!.length, text: docPlain(heading[2] ?? '') }); at++; continue; }
    if (trimmed.includes('|') && DIVIDER.test((lines[at + 1] ?? '').trim())) {
      const rows = [cells(trimmed)];
      at += 2;
      while (at < lines.length && (lines[at] ?? '').includes('|') && (lines[at] ?? '').trim()) { rows.push(cells(lines[at] ?? '')); at++; }
      const width = Math.max(...rows.map((row) => row.length));
      blocks.push({ t: 'table', rows: rows.map((row) => [...row, ...Array<string>(width - row.length).fill('')]) });
      continue;
    }
    const item = ITEM.exec(line);
    if (item) {
      const items: string[] = [];
      const ordered = item[1] !== undefined;
      while (at < lines.length) { const next = ITEM.exec(lines[at] ?? ''); if (!next) break; items.push(docPlain(next[2] ?? '')); at++; }
      blocks.push({ t: 'list', ordered, items: items.filter(Boolean) });
      continue;
    }
    const para: string[] = [];
    while (at < lines.length) {
      const next = (lines[at] ?? '').trim();
      if (!next || /^#{1,6}\s/.test(next) || ITEM.test(lines[at] ?? '') || /^(?:-{3,}|\*{3,}|_{3,})$/.test(next) || (next.includes('|') && DIVIDER.test((lines[at + 1] ?? '').trim()))) break;
      para.push(next); at++;
    }
    blocks.push({ t: 'para', text: para.join(' ') });
  }
  return blocks;
}

export type DocCell = string | number;
/** A cell that is clearly a number becomes one, so the spreadsheet can add it up. */
export function docCell(text: string): DocCell {
  const value = text.trim();
  if (/^-?\d{1,15}(\.\d{1,10})?$/.test(value)) return Number(value);
  if (/^-?\d{1,15},\d{1,2}$/.test(value)) return Number(value.replace(',', '.'));
  return value;
}

export type DocSheet = { name: string; rows: DocCell[][] };
/** Each table becomes a sheet named after the heading above it; a document without tables becomes one column of lines. */
export function docSheets(source: string): DocSheet[] {
  const sheets: DocSheet[] = [];
  const used = new Set<string>();
  let heading = '';
  const name = (wanted: string) => {
    const base = wanted.replace(/[[\]:*?/\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 28) || `Foaie ${sheets.length + 1}`;
    let pick = base;
    for (let n = 2; used.has(pick.toLowerCase()); n++) pick = `${base} ${n}`;
    used.add(pick.toLowerCase());
    return pick;
  };
  const blocks = docBlocks(source);
  for (const block of blocks) {
    if (block.t === 'heading') heading = block.text;
    else if (block.t === 'table') { sheets.push({ name: name(heading), rows: block.rows.map((row, index) => (index === 0 ? row : row.map(docCell))) }); heading = ''; }
  }
  if (sheets.length) return sheets.slice(0, 20);
  const rows = blocks.flatMap((block): DocCell[][] => (block.t === 'heading' || block.t === 'para' ? [[block.text]] : block.t === 'list' ? block.items.map((item) => [item]) : []));
  return [{ name: name(''), rows: rows.length ? rows : [['']] }];
}

export type DocSlide = { title: string; lines: string[] };
const SLIDE_LINES = 7;
/** A new slide starts at each main heading or `---`; long slides continue on the next one. */
export function docSlides(source: string, title: string): DocSlide[] {
  const slides: DocSlide[] = [];
  let current: DocSlide | null = null;
  const add = (line: string) => {
    if (!line) return;
    if (!current) { current = { title, lines: [] }; slides.push(current); }
    if (current.lines.length >= SLIDE_LINES) { current = { title: current.title, lines: [] }; slides.push(current); }
    current.lines.push(line);
  };
  for (const block of docBlocks(source)) {
    if (block.t === 'break') current = null;
    else if (block.t === 'heading' && block.level <= 2) { current = { title: block.text, lines: [] }; slides.push(current); }
    else if (block.t === 'heading') add(block.text);
    else if (block.t === 'para') add(block.text);
    else if (block.t === 'list') block.items.forEach(add);
    else block.rows.forEach((row) => add(row.filter(Boolean).join(' · ')));
  }
  return slides.slice(0, 60);
}

/** A safe file name from the document's title. */
export function docFileName(title: string, kind: DocKind): string {
  const base = title.normalize('NFKC').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'document';
  return `${base}.${kind}`;
}

/** What the first bytes of a built file must be: a PDF header, or the ZIP header the Office formats share. */
export function docBytesOk(bytes: Uint8Array, kind: DocKind): boolean {
  const head = [bytes[0], bytes[1], bytes[2], bytes[3]];
  return kind === 'pdf' ? head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46 : head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
}
