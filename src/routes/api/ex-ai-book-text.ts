import { createFileRoute } from '@tanstack/react-router';

/** The text of a free Project Gutenberg book for the reader inside EX AI; only signed-in EX AI accounts, only by the book's number. */
export const Route = createFileRoute('/api/ex-ai-book-text')({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async ({ request }) => {
        const id = Number(new URL(request.url).searchParams.get('id'));
        if (!Number.isInteger(id) || id < 1 || id > 1_000_000) return new Response('Bad request', { status: 400 });
        const { accountFromRequest } = await import('@/lib/exai-account.server');
        if (!(await accountFromRequest(request))) return new Response('Unauthorized', { status: 401 });
        const { bookText } = await import('@/lib/ex-books.server');
        return bookText(id);
      },
    },
  },
});
