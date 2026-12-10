import { createFileRoute } from '@tanstack/react-router';

/** Streaming endpoint for the in-app EX AI chat; only a signed-in player's own conversation is served. */
export const Route = createFileRoute('/api/ai-chat')({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { callerId, chatStream, parseChatRequest } = await import('@/lib/ex-ai.server');
        const userId = await callerId(request);
        if (!userId) return new Response('Unauthorized', { status: 401 });
        let raw: unknown;
        try { raw = await request.json(); } catch { return new Response('Bad request', { status: 400 }); }
        const input = parseChatRequest(raw, userId);
        if (!input) return new Response('Bad request', { status: 400 });
        return chatStream(userId, input, request);
      },
    },
  },
});
