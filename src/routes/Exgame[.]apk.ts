import { createFileRoute } from '@tanstack/react-router';
import androidApk from '@/assets/exgame-android-1.6.apk.asset.json';
import { APK_MIME } from '@/lib/apk-info';

const builtIn = () => new Response(null, { status: 302, headers: { Location: androidApk.url, 'Cache-Control': 'no-store' } });

/**
 * The one installer address: the build published from Admin, otherwise the built-in Android build.
 * The uploaded file is passed through from this address (ranges included), so phone download managers
 * and in-app browsers never follow a short-lived link on another domain.
 */
async function serve(request: Request, withBody: boolean): Promise<Response> {
  let link: string | null = null;
  try {
    const { currentApk, apkDownloadUrl } = await import('@/lib/apk-release.server');
    const release = await currentApk();
    link = release ? await apkDownloadUrl(release.path) : null;
  } catch { /* The built-in installer keeps downloads working. */ }
  if (!link) return builtIn();

  const range = request.headers.get('range');
  let upstream: Response;
  // A size probe asks for one byte only, so it can still report the full length without sending the file.
  try { upstream = await fetch(link, { headers: withBody ? (range ? { Range: range } : {}) : { Range: 'bytes=0-0' } }); }
  catch { return builtIn(); }
  if (!withBody) {
    await upstream.body?.cancel().catch(() => undefined);
    const total = upstream.headers.get('content-range')?.split('/')[1];
    if (upstream.status !== 206 || !total) return builtIn();
    return new Response(null, { status: 200, headers: { 'Content-Type': APK_MIME, 'Content-Disposition': 'attachment; filename="Exgame.apk"', 'Accept-Ranges': 'bytes', 'Content-Length': total, 'Cache-Control': 'no-store' } });
  }
  if (upstream.status !== 200 && upstream.status !== 206) {
    await upstream.body?.cancel().catch(() => undefined);
    return upstream.status === 416 ? new Response(null, { status: 416, headers: { 'Content-Range': upstream.headers.get('content-range') ?? '' } }) : builtIn();
  }
  const headers = new Headers({
    'Content-Type': APK_MIME,
    'Content-Disposition': 'attachment; filename="Exgame.apk"',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  for (const name of ['content-length', 'content-range', 'etag', 'last-modified']) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers });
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
