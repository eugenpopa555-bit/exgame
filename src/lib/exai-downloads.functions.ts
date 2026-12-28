import { createServerFn } from '@tanstack/react-start';
import { getRequest, setResponseHeader } from '@tanstack/react-start/server';
import { z } from 'zod';
import type { DownloadPackage } from './exai-downloads';
/** What the signed-in EX AI account may download. No file bytes pass through this server. */
export const exaiDownloadCatalog = createServerFn({ method: 'POST' })
  .handler(async (): Promise<{ configured: boolean; available: boolean; packages: Omit<DownloadPackage, 'key'>[] }> => {
    setResponseHeader('Cache-Control', 'private, no-store');
    const { accountFromRequest } = await import('./exai-account.server'); if (!await accountFromRequest(getRequest())) throw new Error('Unauthorized');
    const { readCatalog } = await import('./exai-downloads.server'); const c = await readCatalog();
    return { configured: c.configured, available: c.available, packages: c.packages.map(({ key: _key, ...rest }) => rest) };
  });
/** A fifteen-minute link to one catalogue object, only for a signed-in account. */
export const exaiDownloadTicket = createServerFn({ method: 'POST' })
  .validator((v: unknown) => z.object({ id: z.string().min(2).max(64) }).parse(v))
  .handler(async ({ data }): Promise<{ url: string; bytes: number; sha256: string; version: string } | null> => {
    setResponseHeader('Cache-Control', 'private, no-store');
    const { accountFromRequest } = await import('./exai-account.server'); if (!await accountFromRequest(getRequest())) throw new Error('Unauthorized');
    const { downloadTicket } = await import('./exai-downloads.server'); const t = await downloadTicket(data.id);
    return t ? { url: t.url, bytes: t.pkg.bytes, sha256: t.pkg.sha256, version: t.pkg.version } : null;
  });
