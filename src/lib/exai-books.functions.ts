import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { z } from 'zod';
import { allowAction } from './rate-limit.server';
import { aiCreditsPaused } from './ex-ai-credit.server';
import { accountFromRequest } from './exai-account.server';
import { ACCOUNT_MSG_DAILY, ACCOUNT_MSG_TOTAL_DAILY } from './exai-account';
import { BOOK_ASK_MAX, bookState, type BookInfo, type BookState } from './ex-books';

const DAY = 86400;
const BOOK_LOOKUPS_DAILY = 150;
const bookId = z.number().int().positive().max(1_000_000);

/** Looks a book up in the open catalogues for a signed-in EX AI account. */
export const exaiBookFind = createServerFn({ method: 'POST' })
  .validator((data) => z.object({ title: z.string().trim().min(1).max(120), author: z.string().trim().max(80) }).parse(data))
  .handler(async ({ data }): Promise<{ book: BookInfo | null }> => {
    const account = await accountFromRequest(getRequest());
    if (!account || !(await allowAction(`exai-book:${account.id}`, BOOK_LOOKUPS_DAILY, DAY))) return { book: null };
    const { findBook } = await import('./ex-books.server');
    return { book: await findBook(data) };
  });

/** Where this account stopped in a book, with its bookmarks and notes. */
export const exaiBookState = createServerFn({ method: 'POST' })
  .validator((data) => z.object({ id: bookId }).parse(data))
  .handler(async ({ data }): Promise<{ state: BookState | null }> => {
    const account = await accountFromRequest(getRequest());
    if (!account) return { state: null };
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { data: row } = await db.from('exai_book_state').select('chapter, para, marks, notes').eq('account_id', account.id).eq('book_id', data.id).maybeSingle();
    return { state: bookState(row ?? {}) };
  });

export const exaiBookSave = createServerFn({ method: 'POST' })
  .validator((data) => { const input = z.object({ id: bookId, title: z.string().max(160), state: z.unknown() }).parse(data); return { id: input.id, title: input.title, state: bookState(input.state) }; })
  .handler(async ({ data }): Promise<{ ok: boolean }> => {
    const account = await accountFromRequest(getRequest());
    if (!account) return { ok: false };
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { error } = await db.from('exai_book_state').upsert({ account_id: account.id, book_id: data.id, title: data.title, chapter: data.state.chapter, para: data.state.para, marks: data.state.marks, notes: data.state.notes, updated_at: new Date().toISOString() }, { onConflict: 'account_id,book_id' });
    return { ok: !error };
  });

/** Translates or explains a passage the reader selected; it counts as one of the account's daily messages. */
export const exaiBookAsk = createServerFn({ method: 'POST' })
  .validator((data) => z.object({ kind: z.enum(['translate', 'explain']), text: z.string().trim().min(1).max(BOOK_ASK_MAX), book: z.string().max(160), lang: z.enum(['ro', 'ru', 'en']) }).parse(data))
  .handler(async ({ data }): Promise<{ text: string } | { error: 'credits' | 'limit' | 'failed' }> => {
    const account = await accountFromRequest(getRequest());
    if (!account) return { error: 'failed' };
    if (await aiCreditsPaused()) return { error: 'credits' };
    if (!(await allowAction(`exai-account-msg:${account.id}`, ACCOUNT_MSG_DAILY, DAY)) || !(await allowAction('exai-account-msg:all', ACCOUNT_MSG_TOTAL_DAILY, DAY))) return { error: 'limit' };
    const { passageAnswer } = await import('./ex-books-ask.server');
    return passageAnswer(data);
  });
