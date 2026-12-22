import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { stampInk } from '@/lib/ex-doc-build';
import { inkPoint, inkRgb, inkSegments } from '@/lib/ex-doc-ink';

describe('handwriting on a document page', () => {
  it('keeps a touch as a fraction of the page and never leaves the page', () => {
    expect(inkPoint(50, 100, 200, 400)).toEqual([0.25, 0.25]);
    expect(inkPoint(-5, 900, 200, 400)).toEqual([0, 1]);
    expect(inkPoint(5, 5, 0, 0)).toEqual([0, 0]);
  });
  it('places the writing where it was drawn: the top of the screen is the top of the PDF page', () => {
    const stroke = { page: 0, color: '#111111', width: 0.004, points: [0, 0, 1, 1] };
    expect(inkSegments(stroke, 595, 842)).toEqual([{ start: { x: 0, y: 842 }, end: { x: 595, y: 0 } }]);
    expect(inkSegments({ ...stroke, points: [0.5, 0.5] }, 100, 100)).toHaveLength(1);
    expect(inkSegments({ ...stroke, points: [] }, 100, 100)).toEqual([]);
  });
  it('reads the pen colours', () => {
    expect(inkRgb('#ff0000')).toEqual([1, 0, 0]);
    expect(inkRgb('red')).toEqual([0, 0, 0]);
  });
  it('writes into the file, keeps its pages and ignores writing for a page that does not exist', async () => {
    const empty = await PDFDocument.create();
    empty.addPage([595, 842]);
    const before = await empty.save();
    const file = await stampInk(before.buffer.slice(before.byteOffset, before.byteOffset + before.byteLength) as ArrayBuffer, [
      { page: 0, color: '#1d4ed8', width: 0.004, points: [0.1, 0.9, 0.3, 0.85, 0.5, 0.9] },
      { page: 7, color: '#111111', width: 0.004, points: [0.1, 0.1, 0.2, 0.2] },
    ]);
    const after = new Uint8Array(await new Promise<ArrayBuffer>((done) => { const reader = new FileReader(); reader.onload = () => done(reader.result as ArrayBuffer); reader.readAsArrayBuffer(file); }));
    expect(file.type).toBe('application/pdf');
    expect(after.byteLength).toBeGreaterThan(before.byteLength);
    expect((await PDFDocument.load(after)).getPageCount()).toBe(1);
  });
});
