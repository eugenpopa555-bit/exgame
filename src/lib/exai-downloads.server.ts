import { CATALOG_KEY, parseCatalog, type DownloadPackage } from './exai-downloads';
/** The owner's existing Cloudflare R2 bucket. Files travel phone <-> R2 only, through short-lived signed links. */
const ACCOUNT = '9bb9a9d0190ad86b7f7a3dca7a4d0784', BUCKET = 'exai-maps', REGION = 'auto', SERVICE = 's3';
const HOST = `${ACCOUNT}.r2.cloudflarestorage.com`;
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function hmac(key: ArrayBuffer | Uint8Array, data: string) {
  const k = await crypto.subtle.importKey('raw', key as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', k, enc.encode(data));
}
const rfc3986 = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
export type R2Keys = { id: string; secret: string };
export function r2Keys(): R2Keys | null {
  const id = process.env['R2_ACCESS_KEY_ID']?.trim(), secret = process.env['R2_SECRET_ACCESS_KEY']?.trim();
  return id && secret ? { id, secret } : null;
}
/** Standard S3 query-signed address (SigV4). The secret never leaves the server; the link names one object and one method. */
export async function presign(keys: R2Keys, method: 'GET', key: string, seconds: number, now = new Date(), query: Record<string, string> = {}) {
  const stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, ''), day = stamp.slice(0, 8), scope = `${day}/${REGION}/${SERVICE}/aws4_request`;
  const path = `/${BUCKET}${key ? `/${key.split('/').map(rfc3986).join('/')}` : ''}`;
  const params: Record<string, string> = { ...query, 'X-Amz-Algorithm': 'AWS4-HMAC-SHA256', 'X-Amz-Credential': `${keys.id}/${scope}`, 'X-Amz-Date': stamp, 'X-Amz-Expires': String(seconds), 'X-Amz-SignedHeaders': 'host' };
  const canonicalQuery = Object.keys(params).sort().map((k) => `${rfc3986(k)}=${rfc3986(params[k] ?? '')}`).join('&');
  const request = [method, path, canonicalQuery, `host:${HOST}\n`, 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const toSign = ['AWS4-HMAC-SHA256', stamp, scope, hex(await crypto.subtle.digest('SHA-256', enc.encode(request)))].join('\n');
  let k = await hmac(enc.encode(`AWS4${keys.secret}`), day); for (const part of [REGION, SERVICE, 'aws4_request']) k = await hmac(k, part);
  return `https://${HOST}${path}?${canonicalQuery}&X-Amz-Signature=${hex(await hmac(k, toSign))}`;
}
export function listedObjects(xml: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
    const key = /<Key>([^<]+)<\/Key>/.exec(m[1] ?? '')?.[1], size = /<Size>(\d+)<\/Size>/.exec(m[1] ?? '')?.[1];
    if (key && size) out.set(key.replace(/&amp;/g, '&'), Number(size));
  }
  return out;
}
export type Catalog = { configured: boolean; available: boolean; packages: DownloadPackage[] };
/** Only packages the owner listed AND the bucket really holds (same size) are offered; nothing is invented. */
export async function readCatalog(): Promise<Catalog> {
  const keys = r2Keys(); if (!keys) return { configured: false, available: false, packages: [] };
  try {
    const objects = new Map<string, number>(); let token = '';
    for (let page = 0; page < 5; page++) {
      const reply = await fetch(await presign(keys, 'GET', '', 60, new Date(), { 'list-type': '2', ...(token ? { 'continuation-token': token } : {}) }));
      if (!reply.ok) { console.error('EX AI downloads listing failed', reply.status); return { configured: true, available: false, packages: [] }; }
      const xml = await reply.text(); for (const [k, v] of listedObjects(xml)) objects.set(k, v);
      token = /<NextContinuationToken>([^<]+)<\/NextContinuationToken>/.exec(xml)?.[1] ?? ''; if (!token) break;
    }
    if (!objects.has(CATALOG_KEY)) return { configured: true, available: true, packages: [] };
    const reply = await fetch(await presign(keys, 'GET', CATALOG_KEY, 60));
    if (!reply.ok) return { configured: true, available: false, packages: [] };
    return { configured: true, available: true, packages: parseCatalog(await reply.json(), objects) };
  } catch (e) { console.error('EX AI downloads catalogue failed', e instanceof Error ? e.message : 'unknown'); return { configured: true, available: false, packages: [] }; }
}
export async function downloadTicket(id: string): Promise<{ url: string; pkg: DownloadPackage } | null> {
  const keys = r2Keys(); if (!keys) return null;
  const pkg = (await readCatalog()).packages.find((p) => p.id === id); if (!pkg) return null;
  return { url: await presign(keys, 'GET', pkg.key, 900), pkg };
}
