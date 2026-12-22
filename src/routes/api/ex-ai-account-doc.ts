import { createFileRoute } from '@tanstack/react-router';

/** A document built in the EX AI app, kept briefly so the phone browser can download it; session, size and content are checked on the server. */
export const Route = createFileRoute('/api/ex-ai-account-doc')({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        // Only the EX AI page itself may store a file in an account.
        const origin = request.headers.get('origin');
        if (origin !== null && origin !== new URL(request.url).origin) return new Response('Forbidden', { status: 403 });
        const { storeAccountDoc } = await import('@/lib/exai-doc.server');
        return storeAccountDoc(request);
      },
    },
  },
});
