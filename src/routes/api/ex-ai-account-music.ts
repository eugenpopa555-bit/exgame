import { createFileRoute } from '@tanstack/react-router';

/** Composes the song an EX AI answer offered, for the signed-in account that owns the answer; caps and the credit pause are checked on the server. */
export const Route = createFileRoute('/api/ex-ai-account-music')({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        // Only the EX AI page itself may ask for a song: another site cannot spend through an account's browser.
        const origin = request.headers.get('origin');
        if (origin !== new URL(request.url).origin) return new Response('Forbidden', { status: 403 });
        const { makeAccountSong } = await import('@/lib/exai-music.server');
        return makeAccountSong(request);
      },
    },
  },
});
