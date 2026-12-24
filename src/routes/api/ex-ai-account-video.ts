import { createFileRoute } from '@tanstack/react-router';
export const Route = createFileRoute('/api/ex-ai-account-video')({
  staticData: { sitemap: false },
  server: { handlers: { POST: async ({ request }) => {
    if (request.headers.get('origin') !== new URL(request.url).origin) return new Response('Forbidden', { status: 403 });
    const { accountVideoStatus } = await import('@/lib/exai-video.server');
    return accountVideoStatus(request);
  } } },
});
