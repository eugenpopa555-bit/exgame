import { describe, expect, it } from 'vitest';
import { readNextPianoSong, rememberPianoSong } from '@/game/piano-tiles/song-history';
import { PIANO_SONGS } from '@/game/piano-tiles/songs';

function storage() {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
}

describe('Piano re-entry songs', () => {
  it('opens the next melody on every subsequent entry instead of returning to the first', () => {
    const device = storage();
    expect(readNextPianoSong(device, 'a')).toBe(0);
    rememberPianoSong(device, 'a', 0);
    expect(readNextPianoSong(device, 'a')).toBe(1);
    rememberPianoSong(device, 'a', 1);
    expect(readNextPianoSong(device, 'a')).toBe(2);
  });
  it('keeps replay on the same melody and another song updates the next entry', () => {
    const device = storage();
    rememberPianoSong(device, 'a', 2);
    rememberPianoSong(device, 'a', 2);
    expect(readNextPianoSong(device, 'a')).toBe(3);
    rememberPianoSong(device, 'a', 3);
    expect(readNextPianoSong(device, 'a')).toBe(4);
  });
  it('keeps different players separate and rotates the full song catalog', () => {
    const device = storage();
    const lastIndex = PIANO_SONGS.length - 1;
    rememberPianoSong(device, 'a', lastIndex - 1);
    expect(readNextPianoSong(device, 'b')).toBe(0);
    rememberPianoSong(device, 'a', lastIndex);
    expect(readNextPianoSong(device, 'a')).toBe(0);
  });
  it('falls back safely when saved song indexes are invalid', () => {
    expect(readNextPianoSong({ getItem: () => '999', setItem: () => {} }, 'a')).toBe(0);
  });
});