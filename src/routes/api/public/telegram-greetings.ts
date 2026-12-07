import { createFileRoute } from '@tanstack/react-router';

async function handle(request: Request) {
  const signingKey = process.env['INNGEST_SIGNING_KEY'];
  if (!signingKey) return Response.json({ error: 'Greeting service unavailable' }, { status: 503 });
  const { greetingWorkflowHandler } = await import('@/lib/telegram-greeting-worker.server');
  const url = new URL(request.url);
  const origin = url.hostname === 'localhost' ? 'https://project--98de6cdb-5819-42f2-bebb-daf6c3723368-dev.lovable.app' : url.origin;
  return greetingWorkflowHandler(signingKey, origin)(request);
}

export const Route = createFileRoute('/api/public/telegram-greetings')({
  staticData: { sitemap: false },
  server: { handlers: {
    GET: ({ request }) => handle(request),
    POST: ({ request }) => handle(request),
    PUT: ({ request }) => handle(request),
  } },
});