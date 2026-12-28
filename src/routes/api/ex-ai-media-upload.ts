import { createFileRoute } from '@tanstack/react-router';
export const Route = createFileRoute('/api/ex-ai-media-upload')({
  staticData: { sitemap: false },
  server: { handlers: { POST: async ({ request }) => {
    const origin = request.headers.get('origin');
    if (origin !== null && origin !== new URL(request.url).origin) return new Response('Forbidden', { status: 403 });
    const { uploadMedia } = await import('@/lib/exai-media-upload.server'); return uploadMedia(request);
  } } },
});
