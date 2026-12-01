/** Cloudinary request signature: sorted `key=value` pairs joined by `&`, followed by the API secret, SHA-1 hex. */
export async function cloudinarySignature(params: Record<string, string | number>, secret: string): Promise<string> {
  const base = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('&');
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(base + secret));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export type MediaServiceStatus = {
  configured: boolean;
  /** The account accepts the saved name, key and secret. */
  signIn: boolean;
  /** The key may store new files; null when it was not reached. */
  upload: boolean | null;
  /** The key may read consumption figures; null when it was not reached. */
  usageAllowed: boolean | null;
  usage: { plan: string | null; storageBytes: number | null; bandwidthBytes: number | null; files: number | null; creditsUsed: number | null; creditsLimit: number | null } | null;
};

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function parseCloudinaryUsage(body: unknown): MediaServiceStatus['usage'] {
  const b = (body ?? {}) as Record<string, any>;
  return {
    plan: typeof b['plan'] === 'string' ? b['plan'] : null,
    storageBytes: num(b['storage']?.usage),
    bandwidthBytes: num(b['bandwidth']?.usage),
    files: num(b['resources']),
    creditsUsed: num(b['credits']?.usage),
    creditsLimit: num(b['credits']?.limit),
  };
}
