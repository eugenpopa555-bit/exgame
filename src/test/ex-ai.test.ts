import { describe, expect, it } from 'vitest';
import { ownsPath, parseAttachments, readEvents, threadTitle, fileType, aiFilms, aiPoster, aiPosterLookup } from '@/lib/ex-ai';

const me = '11111111-2222-3333-4444-555555555555';
const other = '99999999-2222-3333-4444-555555555555';

describe('EX AI attachments', () => {
  it('accepts only files in the player\'s own folder', () => {
    expect(ownsPath(me, `${me}/photo-1.jpg`)).toBe(true);
    expect(ownsPath(me, `${other}/photo-1.jpg`)).toBe(false);
    expect(ownsPath(me, `${me}/../${other}/photo.jpg`)).toBe(false);
    expect(ownsPath(me, `${me}/sub/photo.jpg`)).toBe(false);
    expect(ownsPath(me, 42)).toBe(false);
  });
  it('drops foreign or malformed attachments and keeps at most four', () => {
    const mine = { kind: 'image', path: `${me}/a.jpg`, name: 'a.jpg', mime: 'image/jpeg' };
    const list = parseAttachments([mine, { kind: 'image', path: `${other}/b.jpg` }, { kind: 'video', path: `${me}/c.mp4` }, null, mine, mine, mine, mine], me);
    expect(list).toHaveLength(4);
    expect(list.every((item) => item.path === `${me}/a.jpg`)).toBe(true);
    expect(parseAttachments('nope', me)).toEqual([]);
  });
  it('allows documents by extension only', () => {
    expect(fileType('Tema.PDF')).toEqual({ ext: 'pdf', mime: 'application/pdf' });
    expect(fileType('virus.exe')).toBeNull();
  });
});

describe('EX AI conversation', () => {
  it('names a conversation after its first message', () => {
    expect(threadTitle('  Salut,\n ce faci?  ', 'Chat nou')).toBe('Salut, ce faci?');
    expect(threadTitle('', 'Chat nou')).toBe('Chat nou');
    expect(threadTitle('x'.repeat(100), 'Chat nou').length).toBeLessThanOrEqual(48);
  });
  it('reads complete stream lines and keeps the unfinished tail', () => {
    const { events, rest } = readEvents('{"t":"delta","text":"Sa"}\nbroken\n{"t":"delta","text":"lut"}\n{"t":"do');
    expect(events).toEqual([{ t: 'delta', text: 'Sa' }, { t: 'delta', text: 'lut' }]);
    expect(rest).toBe('{"t":"do');
  });
});

describe('EX AI daily limits', () => {
  it('keeps paid generation paused by owner choice while only top-up credit remains', async () => {
    const { AI_PAUSED_FOR_CREDITS } = await import('@/lib/ex-ai');
    expect(AI_PAUSED_FOR_CREDITS).toBe(true);
  });
  it('allows two images and a generous message cap per day', async () => {
    const { AI_DAILY_IMAGES, AI_DAILY_MESSAGES } = await import('@/lib/ex-ai');
    expect(AI_DAILY_IMAGES).toBe(2);
    expect(AI_DAILY_MESSAGES).toBeGreaterThanOrEqual(300);
  });
});

describe('EX AI follow-up ideas', () => {
  it('keeps the idea line out of the answer and returns at most three ideas', async () => {
    const { splitIdeas } = await import('@/lib/ex-ai');
    expect(splitIdeas('Salut!\n§§ Mai multe sfaturi | Setări HUD | 3. Ce armă aleg? | Încă una')).toEqual({ body: 'Salut!\n', ideas: ['Mai multe sfaturi', 'Setări HUD', 'Ce armă aleg?'] });
    expect(splitIdeas('Doar răspuns')).toEqual({ body: 'Doar răspuns', ideas: [] });
  });
  it('never shows a mark that is still arriving', async () => {
    const { splitIdeas } = await import('@/lib/ex-ai');
    expect(splitIdeas('Gata.\n§').body).toBe('Gata.\n');
    expect(splitIdeas('Gata.\n§§ Idee').body).toBe('Gata.\n');
  });
});

 describe('EX AI saved-chat actions', () => {
  it('keeps archived chats out of the main list and restores them without losing identity', async () => {
    const { visibleAiThreads } = await import('@/lib/ex-ai');
    const thread = { id: me, title: 'Tactici Free Fire', pinned: true, locked: false, archived: true, updated_at: '2026-12-10' };
    expect(visibleAiThreads([thread], false, '')).toEqual([]);
    expect(visibleAiThreads([thread], true, ' FREE FIRE ')).toEqual([thread]);
    expect(visibleAiThreads([{ ...thread, archived: false }], false, '')[0]?.id).toBe(me);
  });
  it('requires a six-digit personal code, never partial or non-numeric codes', async () => {
    const { validAiCode } = await import('@/lib/ex-ai');
    expect(validAiCode('123456')).toBe(true);
    expect(validAiCode('12345')).toBe(false);
    expect(validAiCode('1234567')).toBe(false);
    expect(validAiCode('12ab56')).toBe(false);
  });
});

describe('EX AI one-tap shortcuts', () => {
  it('turns platform and app links into at most three safe shortcuts', async () => {
    const { aiActions } = await import('@/lib/ex-ai');
    const body = 'Uite: [@garenafreefire](https://www.instagram.com/garenafreefire/), [un articol](https://example.com/x), ([youtube.com](https://www.youtube.com/watch?v=src)), https://youtu.be/abc123. [Turneu](https://exgame.app/turneu/) [din nou](https://www.instagram.com/garenafreefire/) [TT](https://www.tiktok.com/@ff)';
    expect(aiActions(body)).toEqual([
      { kind: 'web', platform: 'Instagram', label: '@garenafreefire', target: 'https://www.instagram.com/garenafreefire/' },
      { kind: 'web', platform: 'YouTube', label: '', target: 'https://youtu.be/abc123' },
      { kind: 'app', platform: 'EX GAMING', label: 'Turneu', target: '/turneu' },
    ]);
  });
  it('ignores unsafe addresses, look-alike hosts and unknown app pages', async () => {
    const { aiActions } = await import('@/lib/ex-ai');
    expect(aiActions('[a](http://instagram.com/x) [b](javascript:alert(1)) [c](https://instagram.com.evil.io/x) [d](https://evilinstagram.com/x) [e](https://exgame.app/admin) [f](https://user:pw@instagram.com/x)')).toEqual([]);
  });
  it('finds the YouTube videos an answer links to, at most two', async () => {
    const { aiVideos, aiPlatform } = await import('@/lib/ex-ai');
    const body = '[Setări](https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5) https://youtu.be/abcdefghijk. [s](https://youtube.com/shorts/ABCDEFGHIJ1) https://www.youtube.com/results?search_query=x https://youtube.com.evil.io/watch?v=dQw4w9WgXcQ';
    expect(aiVideos(body)).toEqual(['dQw4w9WgXcQ', 'abcdefghijk']);
    expect(aiVideos('http://youtu.be/abcdefghijk https://youtu.be/short')).toEqual([]);
    expect(aiPlatform('https://m.youtube.com/watch?v=x')).toBe('YouTube');
    expect(aiPlatform('https://instagram.com.evil.io/a')).toBeNull();
    expect(aiPlatform('javascript:alert(1)')).toBeNull();
  });
  it('shows a played video once: no site-name citation, no link-only line, no second button', async () => {
    const { aiShownBody, aiActions, aiVideos } = await import('@/lib/ex-ai');
    const body = 'Am găsit un video de la **I GAMERS BD**. ([youtube.com](https://www.youtube.com/watch?v=KN0UVY1VJBo))\n\n[Vezi videoclipul pe YouTube](https://www.youtube.com/watch?v=KN0UVY1VJBo)\n\n[Canalul](https://www.youtube.com/@igamersbd)';
    expect(aiShownBody(body)).toBe('Am găsit un video de la **I GAMERS BD**.\n\n[Canalul](https://www.youtube.com/@igamersbd)');
    expect(aiVideos(body)).toEqual(['KN0UVY1VJBo']);
    expect(aiActions(body).filter((a) => !aiVideos(a.target).length).map((a) => a.target)).toEqual(['https://www.youtube.com/@igamersbd']);
  });
});

describe('film posters in answers', () => {
  it('reads recommended films from their marked lines, once each, at most five', () => {
    const body = '1. 🎬 **John Wick** (2014)\nAcțiune.\n🎬 **«Брат»** (1997)\n- 🎬 **John Wick** (2014)\nUn film bun (2020) fără marcaj';
    expect(aiFilms(body)).toEqual([{ title: 'John Wick', year: '2014' }, { title: 'Брат', year: '1997' }]);
    expect(aiFilms(Array.from({ length: 8 }, (_, i) => `🎬 **Film ${i}** (200${i})`).join('\n'))).toHaveLength(5);
  });
  it('looks Cyrillic titles up in the Russian edition', () => {
    expect(aiPosterLookup({ title: 'Брат', year: '1997' })).toContain('https://ru.wikipedia.org/');
    expect(aiPosterLookup({ title: 'John Wick', year: '2014' })).toContain('https://en.wikipedia.org/');
  });
  it('prefers the upright poster and refuses pictures from other hosts', () => {
    const pages = {
      a: { index: 1 },
      b: { index: 3, thumbnail: { source: 'https://upload.wikimedia.org/x/wide.jpg', width: 365, height: 274 } },
      c: { index: 2, thumbnail: { source: 'https://upload.wikimedia.org/x/poster.jpg', width: 258, height: 387 } },
    };
    expect(aiPoster({ query: { pages } })).toBe('https://upload.wikimedia.org/x/poster.jpg');
    expect(aiPoster({ query: { pages: { a: { index: 1, thumbnail: { source: 'https://evil.example/upload.wikimedia.org/p.jpg', width: 1, height: 2 } }, b: { index: 2, thumbnail: { source: 'http://upload.wikimedia.org/p.jpg', width: 1, height: 2 } } } } })).toBeNull();
    expect(aiPoster(null)).toBeNull();
  });
});
