import { createFileRoute } from '@tanstack/react-router';

const missing = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });

/** The computer (BlueStacks) installer published from Admin; there is no built-in one. */
async function serve(request: Request, withBody: boolean): Promise<Response> {
  try {
    const { serveApk } = await import('@/lib/apk-serve.server');
    return await serveApk(request, withBody, 'pc', missing);
  } catch { return missing(); }
}

export const Route = createFileRoute('/Exgame-PC.apk')({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: ({ request }) => serve(request, true),
      HEAD: ({ request }) => serve(request, false),
    },
  },
});
