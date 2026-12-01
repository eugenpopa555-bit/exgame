import { cloudinarySignature, parseCloudinaryUsage, type MediaServiceStatus } from './cloudinary';

const PROBE_ID = 'exg-health/probe';
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function config() {
  const cloud = process.env['CLOUDINARY_CLOUD_NAME'];
  const key = process.env['CLOUDINARY_API_KEY'];
  const secret = process.env['CLOUDINARY_API_SECRET'];
  return cloud && key && secret ? { cloud, key, secret } : null;
}

/** Checks what the saved Cloudinary key is allowed to do. The upload check stores one pixel and removes it. */
export async function checkCloudinary(): Promise<MediaServiceStatus> {
  const c = config();
  const none: MediaServiceStatus = { configured: !!c, signIn: false, upload: null, usageAllowed: null, usage: null };
  if (!c) return none;
  const api = `https://api.cloudinary.com/v1_1/${encodeURIComponent(c.cloud)}`;
  const auth = { Authorization: `Basic ${btoa(`${c.key}:${c.secret}`)}` };
  const ping = await fetch(`${api}/ping`, { headers: auth }).catch(() => null);
  if (!ping?.ok) {
    if (ping) console.error(`Cloudinary ping failed [${ping.status}]`);
    return none;
  }
  const usageRes = await fetch(`${api}/usage`, { headers: auth }).catch(() => null);
  const usage = usageRes?.ok ? parseCloudinaryUsage(await usageRes.json().catch(() => null)) : null;
  if (usageRes && !usageRes.ok) console.error(`Cloudinary usage failed [${usageRes.status}]: ${(await usageRes.text()).slice(0, 300)}`);

  const signed = { public_id: PROBE_ID, timestamp: Math.floor(Date.now() / 1000), type: 'authenticated' };
  const form = new FormData();
  form.set('file', `data:image/png;base64,${PIXEL}`);
  for (const [k, v] of Object.entries(signed)) form.set(k, String(v));
  form.set('api_key', c.key);
  form.set('signature', await cloudinarySignature(signed, c.secret));
  const up = await fetch(`${api}/image/upload`, { method: 'POST', body: form }).catch(() => null);
  if (up && !up.ok) console.error(`Cloudinary upload check failed [${up.status}]: ${(await up.text()).slice(0, 300)}`);
  if (up?.ok) {
    const del = new URLSearchParams({ ...Object.fromEntries(Object.entries(signed).map(([k, v]) => [k, String(v)])), api_key: c.key, signature: await cloudinarySignature(signed, c.secret) });
    await fetch(`${api}/image/destroy`, { method: 'POST', body: del }).catch(() => null);
  }
  return { configured: true, signIn: true, upload: up ? up.ok : null, usageAllowed: usageRes ? usageRes.ok : null, usage };
}
