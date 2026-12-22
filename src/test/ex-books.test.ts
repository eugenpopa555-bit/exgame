import { describe, expect, it } from 'vitest';
import { aiBooks, bookChapters, bookState, sameBook, searchBook } from '@/lib/ex-books';

describe('EX AI books', () => {
  it('reads the books an answer names from its 📖 lines, at most four', () => {
    const body = 'Uite:\n📖 **Frankenstein** — Mary Shelley\nO poveste.\n- 📖 **Dracula** - Bram Stoker\n📖 **Frankenstein** — Mary Shelley\n📖 **Fără autor**\n📖 **A** — B\n📖 **C** — D';
    expect(aiBooks(body)).toEqual([{ title: 'Frankenstein', author: 'Mary Shelley' }, { title: 'Dracula', author: 'Bram Stoker' }, { title: 'Fără autor', author: '' }, { title: 'A', author: 'B' }]);
    expect(aiBooks('Citește o carte bună 📖 azi.')).toEqual([]);
  });

  it('accepts a catalogue entry only when it is the asked book by the asked author', () => {
    const asked = { title: 'Frankenstein', author: 'Mary Shelley' };
    expect(sameBook(asked, 'Frankenstein; or, The Modern Prometheus', 'Mary Wollstonecraft Shelley')).toBe(true);
    expect(sameBook(asked, 'Frankenstein', 'Dean Koontz')).toBe(false);
    expect(sameBook(asked, 'Dracula', 'Mary Shelley')).toBe(false);
    expect(sameBook({ title: 'The Time Machine', author: '' }, 'Time Machine, The', '')).toBe(true);
  });

  it('removes the Project Gutenberg wrapper and splits the text into chapters', () => {
    const raw = 'Licence text here\r\n\r\n*** START OF THE PROJECT GUTENBERG EBOOK TEST ***\r\n\r\nCHAPTER I\r\n\r\nFirst line\r\nsame paragraph.\r\n\r\nSecond paragraph.\r\n\r\nCHAPTER II\r\n\r\nThird.\r\n\r\n*** END OF THE PROJECT GUTENBERG EBOOK TEST ***\r\n\r\nMore licence';
    expect(bookChapters(raw)).toEqual([{ title: 'CHAPTER I', paras: ['First line same paragraph.', 'Second paragraph.'] }, { title: 'CHAPTER II', paras: ['Third.'] }]);
    const long = bookChapters(Array.from({ length: 150 }, (_, i) => `Paragraph number ${i} of a book without headings.`).join('\n\n'));
    expect(long.length).toBe(3);
    expect(long.every((chapter) => chapter.paras.length <= 60)).toBe(true);
  });

  it('finds a phrase in the book with its place', () => {
    const chapters = [{ title: 'I', paras: ['Nothing here.'] }, { title: 'II', paras: ['Start.', 'The Monster vows revenge.'] }];
    expect(searchBook(chapters, 'monster')).toMatchObject([{ chapter: 1, para: 1 }]);
    expect(searchBook(chapters, 'm')).toEqual([]);
  });

  it('keeps only well-formed bookmarks and notes of a saved place', () => {
    const state = bookState({ chapter: 3, para: 7, marks: [{ chapter: 1, para: 2, label: 'x' }, { chapter: -1, para: 2 }, 'bad', { chapter: 1, para: 2, label: 'again' }], notes: [{ chapter: 0, para: 1, quote: 'q', text: ' note ' }, { chapter: 0, para: 1, text: '' }] });
    expect(state).toEqual({ chapter: 3, para: 7, marks: [{ chapter: 1, para: 2, label: 'x' }], notes: [{ chapter: 0, para: 1, quote: 'q', text: 'note' }] });
    expect(bookState(null)).toEqual({ chapter: 0, para: 0, marks: [], notes: [] });
    expect(bookState({ chapter: 1.5, para: 'x' })).toMatchObject({ chapter: 0, para: 0 });
  });
});
