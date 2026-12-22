import { DOC_MIME, docBlocks, docInline, docSheets, docSlides, type AiDoc, type DocBlock } from './ex-doc';
import { inkRgb, inkSegments, type InkStroke } from './ex-doc-ink';

/**
 * Builds the real file of a document on the phone. Each format's library is fetched only when a
 * document of that format is opened, so the chat itself stays light. Browser only.
 */
export async function buildDoc(doc: AiDoc): Promise<Blob> {
  const blob = doc.kind === 'pdf' ? await pdf(doc) : doc.kind === 'docx' ? await word(doc) : doc.kind === 'xlsx' ? await sheet(doc) : await slides(doc);
  return blob.type === DOC_MIME[doc.kind] ? blob : new Blob([blob], { type: DOC_MIME[doc.kind] });
}

// The built-in PDF font has Latin, Romanian and Cyrillic letters but no emoji.
const printable = (text: string) => text.replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, '').replace(/[ \t]{2,}/g, ' ');

async function pdf(doc: AiDoc): Promise<Blob> {
  const [engine, fonts] = await Promise.all([import('pdfmake/build/pdfmake'), import('pdfmake/build/vfs_fonts')]);
  const pdfMake = ('default' in engine ? engine.default : engine) as typeof import('pdfmake/build/pdfmake');
  pdfMake.addVirtualFileSystem(('default' in fonts ? fonts.default : fonts) as Parameters<typeof pdfMake.addVirtualFileSystem>[0]);
  const runs = (text: string) => docInline(printable(text)).map((run) => ({ text: run.text, bold: run.bold }));
  const sizes = [20, 16, 14, 12, 12, 12];
  const part = (block: DocBlock) => {
    if (block.t === 'heading') return { text: printable(block.text), fontSize: sizes[block.level - 1] ?? 12, bold: true, margin: [0, 12, 0, 6] as [number, number, number, number] };
    if (block.t === 'para') return { text: runs(block.text), margin: [0, 0, 0, 8] as [number, number, number, number] };
    if (block.t === 'list') return { [block.ordered ? 'ol' : 'ul']: block.items.map(printable), margin: [0, 0, 0, 8] as [number, number, number, number] };
    if (block.t === 'table') return { table: { headerRows: 1, widths: (block.rows[0] ?? []).map(() => '*'), body: block.rows.map((row, index) => row.map((cell) => ({ text: printable(cell), bold: index === 0 }))) }, layout: 'lightHorizontalLines', margin: [0, 4, 0, 12] as [number, number, number, number] };
    return { text: '', margin: [0, 6, 0, 6] as [number, number, number, number] };
  };
  const content = [{ text: printable(doc.title), fontSize: 24, bold: true, margin: [0, 0, 0, 14] as [number, number, number, number] }, ...docBlocks(doc.source).map(part)];
  return pdfMake.createPdf({
    info: { title: doc.title },
    pageSize: 'A4',
    pageMargins: [48, 52, 48, 56],
    defaultStyle: { fontSize: 11, lineHeight: 1.3 },
    footer: (page: number, pages: number) => ({ text: `${page} / ${pages}`, alignment: 'center', fontSize: 9, margin: [0, 18, 0, 0] }),
    content,
  } as Parameters<typeof pdfMake.createPdf>[0]).getBlob();
}

async function word(doc: AiDoc): Promise<Blob> {
  const { AlignmentType, Document, HeadingLevel, LevelFormat, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } = await import('docx');
  const levels = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6];
  const runs = (text: string, bold = false) => docInline(text).map((run) => new TextRun({ text: run.text, bold: bold || run.bold }));
  const children: (InstanceType<typeof Paragraph> | InstanceType<typeof Table>)[] = [new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(doc.title)] })];
  let lists = 0;
  const numbering: { reference: string; levels: { level: number; format: (typeof LevelFormat)[keyof typeof LevelFormat]; text: string; alignment: (typeof AlignmentType)[keyof typeof AlignmentType]; style: { paragraph: { indent: { left: number; hanging: number } } } }[] }[] = [];
  for (const block of docBlocks(doc.source)) {
    if (block.t === 'heading') children.push(new Paragraph({ heading: levels[block.level - 1] ?? HeadingLevel.HEADING_3, children: runs(block.text) }));
    else if (block.t === 'para') children.push(new Paragraph({ spacing: { after: 160 }, children: runs(block.text) }));
    else if (block.t === 'list' && block.ordered) {
      // Each numbered list gets its own counter, so the second list starts again at 1.
      const reference = `list-${++lists}`;
      numbering.push({ reference, levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.START, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] });
      block.items.forEach((item) => children.push(new Paragraph({ numbering: { reference, level: 0 }, children: runs(item) })));
    } else if (block.t === 'list') block.items.forEach((item) => children.push(new Paragraph({ bullet: { level: 0 }, children: runs(item) })));
    else if (block.t === 'table') children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: block.rows.map((row, index) => new TableRow({ tableHeader: index === 0, children: row.map((cell) => new TableCell({ children: [new Paragraph({ children: runs(cell, index === 0) })] })) })) }), new Paragraph({ children: [] }));
    else children.push(new Paragraph({ children: [] }));
  }
  return Packer.toBlob(new Document({ title: doc.title, numbering: { config: numbering }, sections: [{ children }] }));
}

async function sheet(doc: AiDoc): Promise<Blob> {
  const write = (await import('write-excel-file/universal-single-thread')).default;
  const sheets = docSheets(doc.source).map((item) => ({ sheet: item.name, data: item.rows.map((row, index) => row.map((value) => (index === 0 ? { value: String(value), fontWeight: 'bold' as const } : value))) }));
  return write(sheets).toBlob();
}

async function slides(doc: AiDoc): Promise<Blob> {
  const Pptx = (await import('pptxgenjs')).default;
  const deck = new Pptx();
  deck.layout = 'LAYOUT_16x9';
  deck.title = doc.title;
  const cover = deck.addSlide();
  cover.addText(doc.title, { x: 0.6, y: 1.9, w: 8.8, h: 1.6, fontSize: 36, bold: true, align: 'center', valign: 'middle', color: '1F1F29' });
  for (const item of docSlides(doc.source, doc.title)) {
    const slide = deck.addSlide();
    slide.addText(item.title, { x: 0.5, y: 0.3, w: 9, h: 0.9, fontSize: 26, bold: true, color: '1F1F29', valign: 'middle' });
    if (item.lines.length) slide.addText(item.lines.map((line) => ({ text: line, options: { bullet: true, breakLine: true } })), { x: 0.6, y: 1.3, w: 8.8, h: 3.9, fontSize: 18, color: '33333D', valign: 'top', paraSpaceAfter: 8 });
  }
  const out = await deck.write({ outputType: 'blob' });
  return out instanceof Blob ? out : new Blob([out as BlobPart]);
}

/** Hands a built file to the person: the phone's share sheet where it can save files, a normal download elsewhere. */
export async function deliverFile(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return; }
    catch (error) { if (error instanceof DOMException && error.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = filename;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Draws the person's handwriting into the pages of a PDF file and returns the new file. */
export async function stampInk(file: Blob | ArrayBuffer, strokes: InkStroke[]): Promise<Blob> {
  const { LineCapStyle, PDFDocument, rgb } = await import('pdf-lib');
  const pdf = await PDFDocument.load(file instanceof Blob ? await file.arrayBuffer() : file);
  const pages = pdf.getPages();
  for (const stroke of strokes) {
    const page = pages[stroke.page];
    if (!page) continue;
    const { width, height } = page.getSize();
    const [r, g, b] = inkRgb(stroke.color);
    for (const piece of inkSegments(stroke, width, height)) page.drawLine({ start: piece.start, end: piece.end, thickness: stroke.width * width, color: rgb(r, g, b), lineCap: LineCapStyle.Round });
  }
  return new Blob([await pdf.save() as BlobPart], { type: DOC_MIME.pdf });
}
