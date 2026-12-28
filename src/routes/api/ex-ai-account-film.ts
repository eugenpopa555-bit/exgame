import { createFileRoute } from '@tanstack/react-router';
export const Route = createFileRoute('/api/ex-ai-account-film')({
  staticData: { sitemap: false },
  server: { handlers: { POST: async ({ request }) => {
    if (request.headers.get('origin') !== new URL(request.url).origin) return new Response('Forbidden', { status: 403 });
    const { accountFilmStatus } = await import('@/lib/exai-film.server');
    return accountFilmStatus(request);
  } } },
});
