import { describe, expect, it } from 'vitest';
import { createRootRoute, createRoute, createRouter, createMemoryHistory } from '@tanstack/react-router';
import { sitemapStaticPaths, sitemapXML } from '@/lib/sitemap';

function fixture() {
  const root = createRootRoute({ staticData: { sitemap: false } });
  const download = createRoute({ getParentRoute: () => root, path: '/descarca', staticData: { sitemap: true } });
  const account = createRoute({ getParentRoute: () => root, path: '/profil', staticData: { sitemap: false } });
  const feed = createRoute({ getParentRoute: () => root, path: '/stiri', staticData: { sitemap: 'exclude-subtree' } });
  const post = createRoute({ getParentRoute: () => feed, path: '/public', staticData: { sitemap: true } });
  const player = createRoute({ getParentRoute: () => root, path: '/player/$uid', staticData: { sitemap: false } });
  return createRouter({ routeTree: root.addChildren([download, account, feed.addChildren([post]), player]), history: createMemoryHistory() });
}

describe('download discovery without private data', () => {
  it('includes downloads and excludes accounts, profiles and all private-feed children', () => {
    expect(sitemapStaticPaths(fixture())).toEqual(['/descarca']);
  });
  it('uses the public origin and does not invent a last modification date', () => {
    const xml = sitemapXML('https://exgame.app', [{ path: '/descarca' }]);
    expect(xml).toContain('<loc>https://exgame.app/descarca</loc>');
    expect(xml).not.toContain('lastmod');
  });
  it('deduplicates destinations', () => {
    expect(sitemapXML('https://exgame.app', [{ path: '/descarca' }, { path: '/descarca' }]).match(/<url>/g)).toHaveLength(1);
  });
  it.each(['//evil.example', '/\\evil.example', '/descarca?token=private', '/descarca#secret'])('refuses unsafe destination %s', (path) => {
    expect(() => sitemapXML('https://exgame.app', [{ path }])).toThrow('Invalid sitemap path');
  });
  it('rejects an origin containing a path', () => {
    expect(() => sitemapXML('https://exgame.app/private', [{ path: '/descarca' }])).toThrow();
  });
});
