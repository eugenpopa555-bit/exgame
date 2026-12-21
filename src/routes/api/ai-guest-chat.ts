import { createFileRoute } from '@tanstack/react-router';

/** Streaming chat for the account-free EX AI link; the secret key and daily caps are checked before anything is spent. */
export const Route = createFileRoute('/api/ai-guest-chat')({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        // Only the link page itself may ask: another site cannot spend the owner's credits through a visitor's browser.
        const origin = request.headers.get('origin');
        if (origin !== null && origin !== new URL(request.url).origin) return new Response('Forbidden', { status: 403 });
        let raw: unknown;
        try { raw = await request.json(); } catch { return new Response('Bad request', { status: 400 }); }
        const { parseGuestChat } = await import('@/lib/guest-translate');
        const input = parseGuestChat(raw);
        if (!input) return new Response('Bad request', { status: 400 });
        const { guestChatStream } = await import('@/lib/guest-ai.server');
        return guestChatStream(input, request);
      },
    },
  },
});
