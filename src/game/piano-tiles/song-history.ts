import { nextSongIndex, PIANO_SONGS } from './songs';

type SongStorage = Pick<Storage, 'getItem' | 'setItem'>;
const keyFor = (userId: string) => `exg-piano-next-song-v1:${userId}`;

export function readNextPianoSong(storage: SongStorage, userId: string): number {
  try {
    const value = storage.getItem(keyFor(userId));
    if (value === null) return 0;
    const index = Number(value);
    return Number.isInteger(index) && index >= 0 && index < PIANO_SONGS.length ? index : 0;
  } catch {
    return 0;
  }
}

export function rememberPianoSong(storage: SongStorage, userId: string, currentIndex: number): void {
  try {
    storage.setItem(keyFor(userId), String(nextSongIndex(currentIndex)));
  } catch {
    // Restricted storage must not prevent playing.
  }
}