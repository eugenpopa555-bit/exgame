import { createFileRoute } from '@tanstack/react-router';

/** Photo and file uploads for signed-in EX AI accounts; the session cookie, size, content and a daily cap are checked on the server. */
export const Route = createFileRoute('/api/ex-ai-account-file')({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        // Only the EX AI page itself may upload: another site cannot write into an account through its browser.
        const origin = request.headers.get('origin');
        if (origin !== null && origin !== new URL(request.url).origin) return new Response('Forbidden', { status: 403 });
        const { storeAccountFile } = await import('@/lib/exai-account-chat.server');
        return storeAccountFile(request);
      },
    },
  },
});
