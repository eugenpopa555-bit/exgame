import { describe, expect, it } from 'vitest';
import { voiceInfo, voicePhotos } from '@/lib/ex-ai-voice-search';
import { parseVoiceSearchArgs } from '@/lib/ex-ai-voice-search.server';

describe('EX AI voice internet search', () => {
  it('reads the spoken search and refuses an empty one', () => {
    expect(parseVoiceSearchArgs('{"query":"  BMW   M5 ","kind":"photos"}')).toEqual({ query: 'BMW M5', kind: 'photos' });
    expect(parseVoiceSearchArgs('{"query":"setări Free Fire","kind":"altceva"}')).toEqual({ query: 'setări Free Fire', kind: 'info' });
    expect(parseVoiceSearchArgs('{"query":"   ","kind":"photos"}')).toBeNull();
    expect(parseVoiceSearchArgs('nu e json')).toBeNull();
  });

  it('shows only real pictures from the public photo library, each once, at most six', () => {
    const good = (n: number) => `https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a${n}/Car_${n}.jpg/960px-Car_${n}.jpg`;
    const photos = voicePhotos([
      { url: `${good(1)}?utm_source=api`, title: 'BMW  M5', page: 'https://en.wikipedia.org/wiki/BMW_M5' },
      { url: good(1), title: 'duplicat' },
      { url: 'https://evil.example/photo.jpg', title: 'alt site' },
      { url: 'javascript:alert(1)', title: 'script' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/x/file.svg', title: 'nu e fotografie' },
      ...[2, 3, 4, 5, 6, 7, 8].map((n) => ({ url: good(n), title: `Car ${n}`, page: 'http://not-https.example' })),
    ]);
    expect(photos).toHaveLength(6);
    expect(photos[0]).toEqual({ url: good(1), title: 'BMW M5', page: 'https://en.wikipedia.org/wiki/BMW_M5' });
    expect(photos[1]).toEqual({ url: good(2), title: 'Car 2', page: '' });
  });

  it('keeps an answer card to short points and https sources, and shows nothing without facts', () => {
    expect(voiceInfo({ title: 'Setări', points: [], sources: [] })).toBeNull();
    const info = voiceInfo({ title: ' Sensibilitate ', points: ['General 95', '', 'Red Dot 90', 3], sources: [{ title: '', url: 'https://www.ff.garena.com/ghid' }, { title: 'x', url: 'http://nesigur.example' }, { title: 'dublu', url: 'https://www.ff.garena.com/ghid' }] });
    expect(info).toEqual({ title: 'Sensibilitate', points: ['General 95', 'Red Dot 90'], sources: [{ title: 'ff.garena.com', url: 'https://www.ff.garena.com/ghid' }] });
  });
});
