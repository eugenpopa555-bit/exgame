/** Pure Xsolla helpers shared by the server function, webhook and tests. */
export type XsollaMode = 'sandbox' | 'live';
const RETURN_HOSTS = new Set(['exgame.app', 'www.exgame.app', 'exgame.lovable.app', 'id-preview--98de6cdb-5819-42f2-bebb-daf6c3723368.lovable.app']);
/** After paying, shoppers may only be sent back to this app's own shop page, never to a caller-chosen site. */
export function xsollaReturnUrl(value: string, requestHost: string | null): string | null {
  let url: URL;
  try { url = new URL(value); } catch { return null; }
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return null;
  if (url.username || url.password) return null;
  const own = !!requestHost && url.host.toLowerCase() === requestHost.toLowerCase();
  if (!own && !RETURN_HOSTS.has(url.hostname.toLowerCase())) return null;
  return `${url.origin}/shop`;
}
export const xsollaMode = (v: string | undefined): XsollaMode => (v === 'live' ? 'live' : 'sandbox');
export const payStationUrl = (token: string, mode: XsollaMode) =>
  `https://${mode === 'sandbox' ? 'sandbox-secure' : 'secure'}.xsolla.com/paystation4/?token=${encodeURIComponent(token)}`;
/** Sandbox (dry_run) payments are never delivered; live paid orders wait for verified delivery. */
export const deliveryFor = (sandbox: boolean, dryRun: boolean) => (sandbox || dryRun ? 'not_applicable' : 'pending') as 'not_applicable' | 'pending';
