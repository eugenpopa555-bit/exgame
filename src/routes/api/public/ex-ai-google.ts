import { createFileRoute } from '@tanstack/react-router';
import { ACCOUNT_PAGE, APP_AGENT, APP_COOKIE, APP_PROOF, APP_RETURN, GOOGLE_PATH, STATE_COOKIE, STATE_SECONDS, googleRedirect, makeState, readCookie, stateMatches } from '@/lib/exai-account';

const stateCookie = (value: string | null) => `${STATE_COOKIE}=${value ?? ''}; Path=${GOOGLE_PATH}; HttpOnly; Secure; SameSite=None; Max-Age=${value ? STATE_SECONDS : 0}`;

function back(reason?: string, cookies: string[] = []) {
  const headers = new Headers({ location: reason ? `${ACCOUNT_PAGE}?e=${reason}` : ACCOUNT_PAGE, 'cache-control': 'no-store' });
  for (const cookie of cookies) headers.append('set-cookie', cookie);
  return new Response(null, { status: 303, headers });
}

/** The last step in the phone browser: hands the single-use code back to the EX AI app. */
function appPage(code: string) {
  const target = `${APP_RETURN}?code=${code}`;
  const html = `<!doctype html><html lang="ro"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>EX AI</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#fff;color:#141024;text-align:center}a{display:inline-block;margin-top:18px;padding:14px 26px;border-radius:999px;background:#2f9bff;color:#fff;font-weight:600;text-decoration:none;font-size:17px}p{margin:0 24px;font-size:17px}</style></head>
<body><main><p>Conectare reușită. Te întorci în EX AI…</p><a href="${target}">Deschide EX AI</a></main><script>location.replace(${JSON.stringify(target)});</script></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'set-cookie': stateCookie(null) } });
}

/**
 * Google sign-in for EX AI accounts, on the owner's own Google client. It creates an EX AI
 * account and its own session only; it never creates or signs in a game account.
 */
export const Route = createFileRoute('/api/public/ex-ai-google')({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const code = url.searchParams.get('code');
        if (code !== null) {
          // Only the EX AI app finishes a sign-in with a code; a link opened in a browser cannot.
          if (!(request.headers.get('user-agent') ?? '').includes(APP_AGENT)) return back('code');
          const server = await import('@/lib/exai-account.server');
          // The code opens a session only in the app page that started this sign-in and still holds its secret.
          const accountId = await server.takeCode(code, readCookie(request.headers.get('cookie'), APP_COOKIE));
          const token = accountId ? await server.createSession(accountId) : null;
          return token ? back(undefined, [server.appCookie(null), server.sessionCookie(token)]) : back('code', [server.appCookie(null)]);
        }
        const asked = url.searchParams.get('app');
        const app = asked !== null && APP_PROOF.test(asked) ? asked : null;
        const redirect = googleRedirect(url.host);
        // Google knows only exgame.app, so a sign-in started anywhere else continues there.
        if (!redirect) return new Response(null, { status: 302, headers: { location: `https://exgame.app${GOOGLE_PATH}?start=1${app ? `&app=${app}` : ''}`, 'cache-control': 'no-store' } });
        const clientId = process.env['GOOGLE_OAUTH_CLIENT_ID']?.trim();
        if (!clientId) return back('google');
        const { randomToken } = await import('@/lib/exai-account.server');
        const nonce = randomToken();
        const state = makeState(nonce, app);
        const target = new URL('https://accounts.google.com/o/oauth2/v2/auth');
        target.search = new URLSearchParams({ client_id: clientId, redirect_uri: redirect, response_type: 'id_token', response_mode: 'form_post', scope: 'openid email profile', nonce, state, prompt: 'select_account' }).toString();
        return new Response(null, { status: 302, headers: { location: target.toString(), 'cache-control': 'no-store', 'set-cookie': stateCookie(state) } });
      },
      POST: async ({ request }) => {
        const clear = [stateCookie(null)];
        let form: FormData;
        try { form = await request.formData(); } catch { return back('google', clear); }
        const native = form.get('native_token');
        if (native !== null) {
          // The EX AI app showed Google's window itself. Google signed this page's fingerprint into the
          // answer, so it opens a session only in the app page that still holds the matching secret.
          const gone = [...clear, (await import('@/lib/exai-account.server')).appCookie(null)];
          if (typeof native !== 'string' || native.length > 8192 || !(request.headers.get('user-agent') ?? '').includes(APP_AGENT)) return back('google', gone);
          const server = await import('@/lib/exai-account.server');
          const expected = await server.appChallenge(readCookie(request.headers.get('cookie'), APP_COOKIE));
          const identity = expected ? await server.verifyGoogle(native, expected) : null;
          if (!identity) return back('google', gone);
          const account = await server.accountFor(identity);
          if (!account) return back('google', gone);
          if (account.blocked) return back('blocked', gone);
          const token = await server.createSession(account.id);
          return token ? back(undefined, [...gone, server.sessionCookie(token)]) : back('google', gone);
        }
        const posted = form.get('state'), proof = form.get('id_token');
        const state = stateMatches(readCookie(request.headers.get('cookie'), STATE_COOKIE), posted);
        if (!state || typeof proof !== 'string' || proof.length > 8192) return back('google', clear);
        const server = await import('@/lib/exai-account.server');
        const identity = await server.verifyGoogle(proof, state.nonce);
        if (!identity) return back('google', clear);
        const account = await server.accountFor(identity);
        if (!account) return back('google', clear);
        if (account.blocked) return back('blocked', clear);
        if (state.appProof) {
          const code = await server.createCode(account.id, state.appProof);
          return code ? appPage(code) : back('google', clear);
        }
        const token = await server.createSession(account.id);
        return token ? back(undefined, [...clear, server.sessionCookie(token)]) : back('google', clear);
      },
    },
  },
});
