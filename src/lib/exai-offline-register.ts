/** The only app-shell registrar. Never runs in dev, editor previews or embedded frames. */
export function offlinePreviewHost(host: string) {
  const lower = host.toLowerCase(); const label = lower.split('.')[0] ?? '';
  return ['lovableproject.com', 'lovableproject-dev.com', 'beta.lovable.dev'].some((h) => lower === h || lower.endsWith(`.${h}`)) || (/\.(lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(lower) && (/^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(label) || /^project--.+-dev$/.test(label)));
}
export async function registerExaiOffline() {
  if (!('serviceWorker' in navigator) || navigator.userAgent.includes('EXAIApp')) return;
  const refused = !import.meta.env.PROD || window.top !== window.self || offlinePreviewHost(location.hostname) || new URLSearchParams(location.search).get('sw') === 'off';
  if (refused) { for (const reg of await navigator.serviceWorker.getRegistrations()) if (reg.active?.scriptURL.endsWith('/sw.js') || reg.waiting?.scriptURL.endsWith('/sw.js') || reg.installing?.scriptURL.endsWith('/sw.js')) await reg.unregister(); return; }
  const reg = await navigator.serviceWorker.register('/sw.js');
  // Generic reader only: never put private account HTML into navigation caches.
  try {
    const cache = await caches.open(`workbox-runtime-${reg.scope}`);
    const response = await fetch('/exai-offline/index.html', { cache: 'reload' });
    if (response.ok && !await cache.match(location.pathname)) await cache.put(location.pathname, response);
  } catch { /* The generated precache still has the standalone reader. */ }
}
