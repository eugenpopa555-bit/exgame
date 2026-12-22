import { createFileRoute } from '@tanstack/react-router';

/** Streaming chat for signed-in EX AI accounts; the session cookie and daily caps are checked before anything is spent. */
export const Route = createFileRoute('/api/ex-ai-account-chat')({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        // Only the EX AI page itself may ask: another site cannot write into an account through its browser.
        const origin = request.headers.get('origin');
        if (origin !== null && origin !== new URL(request.url).origin) return new Response('Forbidden', { status: 403 });
        let raw: unknown;
        try { raw = await request.json(); } catch { return new Response('Bad request', { status: 400 }); }
        const { parseAccountChat } = await import('@/lib/exai-account');
        const input = parseAccountChat(raw);
        if (!input) return new Response('Bad request', { status: 400 });
        const { accountChatStream } = await import('@/lib/exai-account-chat.server');
        return accountChatStream(input, request);
      },
    },
  },
});
