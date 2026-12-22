import { describe, expect, it } from 'vitest';
import { aiDocs, docBlocks, docBytesOk, docCell, docFileName, docSheets, docShownBody, docSlides, docWriting } from '@/lib/ex-doc';

const ANSWER = 'Gata, uite documentul.\n\n:::doc pdf Plan de antrenament\n# Luni\nAlergare **ușoară** 20 de minute.\n- Încălzire\n- Întindere\n:::\n\nSpor!';

describe('documents written in an answer', () => {
  it('finds a finished document and hides its block from the text', () => {
    expect(aiDocs(ANSWER)).toEqual([{ kind: 'pdf', title: 'Plan de antrenament', source: '# Luni\nAlergare **ușoară** 20 de minute.\n- Încălzire\n- Întindere' }]);
    expect(docShownBody(ANSWER)).toBe('Gata, uite documentul.\n\nSpor!');
    expect(docWriting(ANSWER)).toBe(false);
  });
  it('does not show a document that is still being written', () => {
    const half = 'Scriu acum.\n:::doc xlsx Buget\n| A | B |';
    expect(aiDocs(half)).toEqual([]);
    expect(docShownBody(half)).toBe('Scriu acum.');
    expect(docWriting(half)).toBe(true);
  });
  it('accepts only the four formats and at most two documents', () => {
    expect(aiDocs(':::doc exe Virus\nx\n:::')).toEqual([]);
    expect(aiDocs([1, 2, 3].map((n) => `:::doc docx Doc ${n}\ntext\n:::`).join('\n'))).toHaveLength(2);
  });
  it('reads headings, lists and tables', () => {
    expect(docBlocks('## Titlu\n1. unu\n2. doi\n\n| Nume | Preț |\n|---|---|\n| Pâine | 5 |')).toEqual([
      { t: 'heading', level: 2, text: 'Titlu' },
      { t: 'list', ordered: true, items: ['unu', 'doi'] },
      { t: 'table', rows: [['Nume', 'Preț'], ['Pâine', '5']] },
    ]);
  });
  it('turns tables into sheets with real numbers', () => {
    expect(docSheets('## Ianuarie\n| Nume | Preț |\n|---|---|\n| Pâine | 5,50 |\n| Lapte | 7 |')).toEqual([{ name: 'Ianuarie', rows: [['Nume', 'Preț'], ['Pâine', 5.5], ['Lapte', 7]] }]);
    expect(docCell('0755 123')).toBe('0755 123');
  });
  it('starts a slide at each main heading', () => {
    expect(docSlides('## Unu\n- a\n- b\n## Doi\ntext', 'Prezentare')).toEqual([{ title: 'Unu', lines: ['a', 'b'] }, { title: 'Doi', lines: ['text'] }]);
  });
  it('makes a safe file name and checks the file header', () => {
    expect(docFileName('Plan: ziua/1?', 'pdf')).toBe('Plan ziua 1.pdf');
    expect(docBytesOk(new Uint8Array([0x25, 0x50, 0x44, 0x46]), 'pdf')).toBe(true);
    expect(docBytesOk(new Uint8Array([0x25, 0x50, 0x44, 0x46]), 'docx')).toBe(false);
    expect(docBytesOk(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), 'xlsx')).toBe(true);
  });
});
