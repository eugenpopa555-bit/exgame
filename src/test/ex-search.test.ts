import { describe, expect, it } from 'vitest';
import { searchQuery, shortcutLink, swipeSide, webResults } from '@/lib/ex-search';

describe('EX Search', () => {
  it('opens only on a quick sideways swipe, not while scrolling or dragging slowly', () => {
    expect(swipeSide(-120, 10, 200)).toBe('left');
    expect(swipeSide(120, -20, 200)).toBe('right');
    expect(swipeSide(-40, 0, 200)).toBeNull();
    expect(swipeSide(-120, 100, 200)).toBeNull();
    expect(swipeSide(-120, 10, 900)).toBeNull();
  });

  it('shows only https pages, each once, as plain text', () => {
    const list = webResults([
      { title: 'Free <b>Fire</b> &amp; friends', url: 'https://www.example.com/a', snippet: '<span class="searchmatch">Free</span> Fire', date: '2026-12-01T10:00:00Z' },
      { title: 'Same page', url: 'https://www.example.com/a' },
      { title: 'Not safe', url: 'http://example.com/b' },
      { title: 'Script', url: 'javascript:alert(1)' },
      { url: 'https://site.org/page', snippet: '#### Game | | --- | Garena' },
    ]);
    expect(list).toEqual([
      { title: 'Free Fire & friends', url: 'https://www.example.com/a', host: 'example.com', snippet: 'Free Fire', date: '2026-12-01' },
      { title: 'site.org', url: 'https://site.org/page', host: 'site.org', snippet: 'Game Garena', date: '' },
    ]);
  });

  it('accepts a typed site as an https shortcut and refuses anything else', () => {
    expect(shortcutLink('youtube.com')).toBe('https://youtube.com/');
    expect(shortcutLink(' https://t.me/exgaming ')).toBe('https://t.me/exgaming');
    expect(shortcutLink('http://site.com')).toBeNull();
    expect(shortcutLink('javascript:alert(1)')).toBeNull();
    expect(shortcutLink('https://user:pass@site.com')).toBeNull();
    expect(shortcutLink('nothing')).toBeNull();
  });

  it('keeps the search one short line', () => {
    expect(searchQuery('  free   fire\n settings ')).toBe('free fire settings');
    expect(searchQuery('   ')).toBe('');
    expect(searchQuery('x'.repeat(400))).toHaveLength(160);
  });
});
