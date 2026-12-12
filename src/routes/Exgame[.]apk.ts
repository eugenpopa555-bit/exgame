import { createFileRoute } from '@tanstack/react-router';
import androidApk from '@/assets/exgame-android-1.6.apk.asset.json';

const builtIn = () => new Response(null, { status: 302, headers: { Location: androidApk.url, 'Cache-Control': 'no-store' } });

/** The one phone installer address: the build published from Admin, otherwise the built-in Android build. */
async function serve(request: Request, withBody: boolean): Promise<Response> {
  try {
    const { serveApk } = await import('@/lib/apk-serve.server');
    return await serveApk(request, withBody, 'phone', builtIn);
  } catch { return builtIn(); }
}

export const Route = createFileRoute('/Exgame.apk')({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: ({ request }) => serve(request, true),
      HEAD: ({ request }) => serve(request, false),
    },
  },
});
