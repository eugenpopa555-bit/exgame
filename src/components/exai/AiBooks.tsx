import { Suspense, lazy, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { BookOpen, Download, ExternalLink, Headphones } from 'lucide-react';
import { aiBooks, type AiBook, type BookInfo } from '@/lib/ex-books';
import { exaiBookFind } from '@/lib/exai-books.functions';
import { GlassAudio } from './GlassAudio';
import { GlassOverlay } from './GlassOverlay';
import type { Words } from './GuestAi';

const BookReader = lazy(() => import('./BookReader'));
type Open = { kind: 'read' | 'listen'; book: BookInfo };

function BookCard({ asked, T, onOpen }: { asked: AiBook; T: Words; onOpen: (open: Open) => void }) {
  const find = useServerFn(exaiBookFind);
  const lookup = useQuery({ queryKey: ['exai-book', asked.title.toLowerCase(), asked.author.toLowerCase()], staleTime: Infinity, gcTime: 60 * 60_000, retry: 1, queryFn: async () => (await find({ data: asked })).book });
  const book = lookup.data;
  if (lookup.isPending) return <article className="exbook-card" data-wait="true" aria-busy="true"><span className="exbook-cover" /><div><strong>{asked.title}</strong><small>{T('Caut cartea…', 'Ищу книгу…', 'Looking for the book…')}</small></div></article>;
  if (!book) return <article className="exbook-card"><span className="exbook-cover" aria-hidden="true">📖</span><div><strong>{asked.title}</strong>{asked.author && <small>{asked.author}</small>}<p>{lookup.isError ? T('Bibliotecile nu au răspuns. Încearcă mai târziu.', 'Библиотеки не ответили. Попробуй позже.', 'The libraries did not answer. Try again later.') : T('Nu am găsit cartea în bibliotecile libere.', 'Книга не найдена в открытых библиотеках.', 'The book was not found in the open libraries.')}</p></div></article>;
  const facts = [book.year, book.pages ? T(`${book.pages} pagini`, `${book.pages} стр.`, `${book.pages} pages`) : null].filter(Boolean).join(' · ');
  return <article className="exbook-card">
    <span className="exbook-cover">{book.cover ? <img src={book.cover} alt={T(`Coperta: ${book.title}`, `Обложка: ${book.title}`, `Cover: ${book.title}`)} loading="lazy" width={120} height={180} referrerPolicy="no-referrer" /> : <span aria-hidden="true">📖</span>}</span>
    <div>
      <strong>{book.title}</strong>
      <small>{[book.author, facts].filter(Boolean).join(' · ')}</small>
      {book.description && <p className="line-clamp-4">{book.description}</p>}
      <div className="exbook-actions">
        {book.gutenberg && <button type="button" className="exglass-pill" data-main="true" onClick={() => onOpen({ kind: 'read', book })}><BookOpen />{T('Citește cartea', 'Читать книгу', 'Read the book')}</button>}
        {book.audio && <button type="button" className="exglass-pill" onClick={() => onOpen({ kind: 'listen', book })}><Headphones />{T('Ascultă cartea', 'Слушать книгу', 'Listen to the book')}</button>}
        {book.gutenberg && <a className="exglass-pill" href={`https://www.gutenberg.org/ebooks/${book.gutenberg}.epub3.images`} target="_blank" rel="noopener noreferrer"><Download />{T('Descarcă', 'Скачать', 'Download')}</a>}
        {book.source && <a className="exglass-pill" href={book.source} target="_blank" rel="noopener noreferrer"><ExternalLink />{book.gutenberg ? 'Open Library' : T('Vezi sursa', 'Открыть источник', 'Open the source')}</a>}
      </div>
      {!book.gutenberg && <em>{T('Cartea nu este liberă pentru citit integral aici.', 'Эту книгу нельзя свободно читать целиком здесь.', 'This book is not free to read in full here.')}</em>}
    </div>
  </article>;
}

/** Real book cards under an answer: cover and facts from the open libraries, with reading and listening inside the chat when the book is free. */
export function AiBooks({ body, T, ui }: { body: string; T: Words; ui: 'ro' | 'ru' | 'en' }) {
  const books = useMemo(() => aiBooks(body), [body]);
  const [open, setOpen] = useState<Open | null>(null);
  if (!books.length) return null;
  const close = () => setOpen(null);
  const closeLabel = T('Închide', 'Закрыть', 'Close');
  return <div className="exbook-cards">
    {books.map((book) => <BookCard key={book.title} asked={book} T={T} onOpen={setOpen} />)}
    {open?.kind === 'read' && open.book.gutenberg && <Suspense fallback={null}><BookReader book={open.book} id={open.book.gutenberg} T={T} ui={ui} onClose={close} /></Suspense>}
    {open?.kind === 'listen' && open.book.audio && <GlassOverlay label={open.book.title} closeLabel={closeLabel} onClose={close}>
      <div className="exglass-body"><GlassAudio tracks={open.book.audio.tracks} cover={open.book.cover} credit={{ label: T('Înregistrare liberă de la LibriVox', 'Свободная запись LibriVox', 'A free recording from LibriVox'), url: open.book.audio.page }} T={T} /></div>
    </GlassOverlay>}
  </div>;
}
