import { describe, expect, it } from 'vitest';
import { offlinePreviewHost } from '@/lib/exai-offline-register';
describe('offline service worker preview guards', () => {
  it.each(['id-preview--abc.lovable.app', 'preview-2--abc.lovable.app', 'project--abc-dev.lovable.app', 'x.lovableproject.com', 'beta.lovable.dev'])('rejects preview %s', (host) => expect(offlinePreviewHost(host)).toBe(true));
  it.each(['exgame.app', 'www.exgame.app', 'exgame.lovable.app', 'preview-v2--shop.example.com'])('keeps published domain %s eligible', (host) => expect(offlinePreviewHost(host)).toBe(false));
});
