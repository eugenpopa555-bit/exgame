import { describe, expect, it } from 'vitest';
import { aiGalleries, aiSources, liveImages, liveShownBody, searchKey, videoClock } from '@/lib/ex-live';
import { parseAccountChat } from '@/lib/exai-account';

describe('EX AI live internet results', () => {
  it('reads the photo searches from the 🖼 lines, at most two', () => {
    expect(aiGalleries('Uite:\n🖼 **Eiffel Tower at night**\n- 🖼️ **Samsung Galaxy S25 Ultra**\n🖼 **eiffel tower at night**\n🖼 **A treia**')).toEqual(['Eiffel Tower at night', 'Samsung Galaxy S25 Ultra']);
    expect(aiGalleries('Am pus o poză 🖼 în mesaj.')).toEqual([]);
  });

  it('accepts only https pages as sources, each once, at most six', () => {
    const body = 'Text.\n🌐 [Știri **azi**](https://www.example.com/a)\n🌐 [Nesigur](http://example.com/b)\n🌐 [Din nou](https://www.example.com/a)\n- 🌐 [Altul](https://news.example.org/x?y=1)';
    expect(aiSources(body)).toEqual([{ url: 'https://www.example.com/a', host: 'example.com', title: 'Știri azi' }, { url: 'https://news.example.org/x?y=1', host: 'news.example.org', title: 'Altul' }]);
    expect(aiSources(Array.from({ length: 9 }, (_, i) => `🌐 [S${i}](https://s${i}.example.com/)`).join('\n'))).toHaveLength(6);
  });

  it('leaves the photo and source lines out of the shown text', () => {
    expect(liveShownBody('Turnul este în Paris.\n🖼 **Eiffel Tower**\n\n🌐 [Wikipedia](https://en.wikipedia.org/wiki/Eiffel_Tower)')).toBe('Turnul este în Paris.');
  });

  it('keeps real https photographs and refuses logos, icons, plain http and repeats', () => {
    const page = 'https://example.com/page';
    const found = liveImages([
      { url: 'https://cdn.example.com/photos/tower.jpg', title: 'Tower', page },
      { url: 'https://cdn.example.com/photos/tower.jpg', title: 'Again', page },
      { url: 'http://cdn.example.com/photos/plain.jpg', title: 'Plain', page },
      { url: 'https://cdn.example.com/site-logo.png', title: 'Logo', page },
      { url: 'https://cdn.example.com/a/icon-512.png', title: 'Icon', page },
      { url: 'https://cdn.example.com/drawing.svg', title: 'Svg', page },
      { url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/80/W.svg/20px-W.svg.png?utm_source=x', title: 'Tiny', page },
      { url: 'https://cdn.example.com/photos/no-page.jpg', title: 'No page', page: 'javascript:alert(1)' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a8/Tour_Eiffel.jpg/800px-Tour_Eiffel.jpg?utm_source=x', title: '', page: 'https://commons.wikimedia.org/wiki/File:Tour_Eiffel.jpg' },
    ]);
    expect(found).toEqual([
      { url: 'https://cdn.example.com/photos/tower.jpg', page, host: 'example.com', free: false, title: 'Tower' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a8/Tour_Eiffel.jpg/800px-Tour_Eiffel.jpg', page: 'https://commons.wikimedia.org/wiki/File:Tour_Eiffel.jpg', host: 'commons.wikimedia.org', free: true, title: 'commons.wikimedia.org' },
    ]);
  });

  it('marks a picture free to download only on the media library hosts', () => {
    const page = 'https://example.com/';
    expect(liveImages([{ url: 'https://wikimedia.org.evil.example/p.jpg', page }, { url: 'https://notwikimedia.org/p.jpg', page }, { url: 'https://upload.wikimedia.org/wikipedia/en/e/e4/Film_poster.jpg', page }]).map((image) => image.free)).toEqual([false, false, false]);
  });

  it('writes video lengths the way a player shows them', () => {
    expect(videoClock('PT3M7S')).toBe('3:07');
    expect(videoClock('PT1H2M3S')).toBe('1:02:03');
    expect(videoClock('PT45S')).toBe('0:45');
    expect(videoClock('P0D')).toBe('');
    expect(videoClock(null)).toBe('');
  });

  it('refuses provider keys that are too short or contain spaces', () => {
    expect(searchKey(' 0123456789abcdef0123456789abcdef ')).toBe('0123456789abcdef0123456789abcdef');
    expect(searchKey('short')).toBeNull();
    expect(searchKey('0123456789abcdef 0123456789abcdef')).toBeNull();
  });

  it('starts an internet search only when the globe was really on', () => {
    expect(parseAccountChat({ text: 'știri', web: true })?.web).toBe(true);
    expect(parseAccountChat({ text: 'știri', web: 'true' })?.web).toBe(false);
    expect(parseAccountChat({ text: 'știri' })?.web).toBe(false);
  });
});
