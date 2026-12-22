/**
 * MIDI files EX AI writes in an answer, for FL Studio and other music programs. The answer carries
 * each one between a `:::midi <title>` line and a `:::` line as simple note lines; the app shows a
 * card that plays the notes and builds the real .mid file on the phone when the person downloads it.
 */
export type MidiNote = { start: number; length: number; pitch: number; velocity: number };
export type MidiTrack = { name: string; drums: boolean; program: number; notes: MidiNote[] };
export type MidiSong = { tempo: number; tracks: MidiTrack[] };
export type AiMidi = { title: string; source: string };

export const MIDI_MAX = 2;
export const MIDI_SOURCE_MAX = 40_000;
export const MIDI_TRACKS_MAX = 8;
export const MIDI_NOTES_MAX = 3000;
export const MIDI_BEATS_MAX = 1024;
export const MIDI_MIME = 'audio/midi';
const TICKS = 480;

const OPEN = /^:::midi[ \t]+(.{1,160})$/i;
const CLOSE = /^:::(?:end)?$/i;

function scan(body: string) {
  const found: AiMidi[] = [];
  const shown: string[] = [];
  let open: { title: string; lines: string[] } | null = null;
  for (const line of body.split('\n')) {
    const trimmed = line.trim();
    if (open) {
      if (CLOSE.test(trimmed)) { found.push({ title: open.title, source: open.lines.join('\n').trim().slice(0, MIDI_SOURCE_MAX) }); open = null; }
      else open.lines.push(line);
      continue;
    }
    const start = OPEN.exec(trimmed);
    if (start) open = { title: (start[1] ?? '').replace(/[*_`#]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120) || 'MIDI', lines: [] };
    else shown.push(line);
  }
  // Only a block that really holds notes becomes a card.
  return { found: found.filter((item) => midiSong(item.source).tracks.length > 0).slice(0, MIDI_MAX), shown: shown.join('\n'), writing: open !== null };
}

/** The finished MIDI files of an answer; one still being written is not shown yet. */
export const aiMidis = (body: string): AiMidi[] => (body.includes(':::midi') ? scan(body).found : []);
/** The answer without its MIDI blocks, which the app draws as cards instead. */
export const midiShownBody = (body: string): string => (body.includes(':::midi') ? scan(body).shown.replace(/\n{3,}/g, '\n\n').trim() : body);
/** True while an answer that is still arriving has an unfinished MIDI block. */
export const midiWriting = (body: string): boolean => body.includes(':::midi') && scan(body).writing;

const STEP: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
/** General MIDI drum notes by their everyday names. */
const DRUM: Record<string, number> = { kick: 36, bd: 36, snare: 38, sd: 38, rim: 37, clap: 39, hat: 42, hihat: 42, hh: 42, closedhat: 42, openhat: 46, oh: 46, pedalhat: 44, tom: 45, lowtom: 41, midtom: 47, hightom: 50, crash: 49, ride: 51, shaker: 70, cowbell: 56, tambourine: 54, perc: 60 };
/** General MIDI instruments by their everyday names. */
const SOUND: Record<string, number> = { piano: 0, epiano: 4, keys: 4, bell: 10, organ: 16, guitar: 25, bass: 33, sub: 38, synthbass: 38, '808': 38, strings: 48, choir: 52, brass: 61, lead: 81, pad: 89, pluck: 45, flute: 73, sax: 65 };

/** A note name (C4 = 60, the piano's middle C), a drum name or a MIDI number as a MIDI pitch; null when unknown. */
export function midiPitch(text: string, drums = false): number | null {
  const word = text.trim().toLowerCase();
  if (/^\d{1,3}$/.test(word)) { const value = Number(word); return value <= 127 ? value : null; }
  if (drums) return DRUM[word.replace(/[-_ ]/g, '')] ?? null;
  const name = /^([a-g])([#b♯♭]?)(-?\d)$/.exec(word);
  if (!name) return null;
  const pitch = (STEP[name[1] ?? 'c'] ?? 0) + (name[2] === '#' || name[2] === '♯' ? 1 : name[2] === 'b' || name[2] === '♭' ? -1 : 0) + (Number(name[3]) + 1) * 12;
  return pitch >= 0 && pitch <= 127 ? pitch : null;
}

const count = (text: string) => Number(text.replace(',', '.'));
const TRACK = /^track\b[ \t:]*([^|]*?)(?:\|[ \t]*(.+))?$/i;
const NOTE = /^(\d+(?:[.,]\d+)?)[ \t]+(\S+)[ \t]+(\d+(?:[.,]\d+)?)(?:[ \t]+(\d{1,3}))?$/;

/** Reads the note lines of a block: `tempo 120`, `track Name | bass`, then `start notes length [loudness]` in beats. */
export function midiSong(source: string): MidiSong {
  const song: MidiSong = { tempo: 120, tracks: [] };
  let track: MidiTrack | null = null;
  let total = 0;
  for (const raw of source.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;
    const tempo = /^(?:tempo|bpm)[ \t:=]*(\d{2,3}(?:[.,]\d+)?)/i.exec(line);
    if (tempo) { song.tempo = Math.min(240, Math.max(40, Math.round(count(tempo[1] ?? '120')))); continue; }
    const head = TRACK.exec(line);
    if (head) {
      if (song.tracks.length >= MIDI_TRACKS_MAX) { track = null; continue; }
      const sound = (head[2] ?? '').trim().toLowerCase().replace(/[-_ ]/g, '');
      const drums = /^(drums?|tobe|ударные|percussion)$/.test(sound);
      const program = /^\d{1,3}$/.test(sound) ? Math.min(127, Number(sound)) : SOUND[sound] ?? 0;
      track = { name: (head[1] ?? '').trim().slice(0, 40) || `Track ${song.tracks.length + 1}`, drums, program, notes: [] };
      song.tracks.push(track);
      continue;
    }
    const note = NOTE.exec(line);
    if (!note) continue;
    if (!track) { if (song.tracks.length) continue; track = { name: 'Track 1', drums: false, program: 0, notes: [] }; song.tracks.push(track); }
    const start = count(note[1] ?? '0');
    if (!(start >= 0) || start >= MIDI_BEATS_MAX) continue;
    const length = Math.min(64, Math.max(0.0625, count(note[3] ?? '1')));
    const velocity = note[4] ? Math.min(127, Math.max(1, Number(note[4]))) : 100;
    for (const part of (note[2] ?? '').split('+')) {
      const pitch = midiPitch(part, track.drums);
      if (pitch === null || total >= MIDI_NOTES_MAX) continue;
      track.notes.push({ start, length, pitch, velocity });
      total += 1;
    }
  }
  song.tracks = song.tracks.filter((item) => item.notes.length > 0);
  for (const item of song.tracks) item.notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  return song;
}

/** The length of the song in beats. */
export const midiBeats = (song: MidiSong): number => song.tracks.reduce((end, track) => track.notes.reduce((last, note) => Math.max(last, note.start + note.length), end), 0);
export const midiNoteCount = (song: MidiSong): number => song.tracks.reduce((sum, track) => sum + track.notes.length, 0);

const text = (value: string) => [...new TextEncoder().encode(value)];
const long = (value: number) => [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255];
function gap(value: number) {
  const bytes = [value & 127];
  for (let rest = value >>> 7; rest > 0; rest >>>= 7) bytes.unshift((rest & 127) | 128);
  return bytes;
}
function chunk(events: { tick: number; order: number; bytes: number[] }[]) {
  const body: number[] = [];
  let now = 0;
  for (const event of [...events].sort((a, b) => a.tick - b.tick || a.order - b.order)) { body.push(...gap(event.tick - now), ...event.bytes); now = event.tick; }
  body.push(0, 0xff, 0x2f, 0);
  return [...text('MTrk'), ...long(body.length), ...body];
}

/** The song as a standard MIDI file (format 1, 480 ticks a beat) that FL Studio and other programs open. */
export function midiBytes(song: MidiSong): Uint8Array {
  const pace = Math.round(60_000_000 / song.tempo);
  const out = [...text('MThd'), ...long(6), 0, 1, 0, song.tracks.length + 1, TICKS >> 8, TICKS & 255];
  out.push(...chunk([{ tick: 0, order: 0, bytes: [0xff, 0x51, 3, (pace >> 16) & 255, (pace >> 8) & 255, pace & 255] }, { tick: 0, order: 1, bytes: [0xff, 0x58, 4, 4, 2, 24, 8] }]));
  let free = 0;
  for (const track of song.tracks) {
    // Channel 10 belongs to drums; every other track gets a channel of its own.
    const channel = track.drums ? 9 : (free === 9 ? (free += 1) : free) % 16;
    if (!track.drums) free += 1;
    const name = text(track.name).slice(0, 100);
    const events = [{ tick: 0, order: 0, bytes: [0xff, 3, name.length, ...name] }];
    if (!track.drums) events.push({ tick: 0, order: 1, bytes: [0xc0 | channel, track.program] });
    for (const note of track.notes) {
      const on = Math.round(note.start * TICKS);
      const off = Math.max(on + 1, Math.round((note.start + note.length) * TICKS));
      events.push({ tick: on, order: 3, bytes: [0x90 | channel, note.pitch, note.velocity] }, { tick: off, order: 2, bytes: [0x80 | channel, note.pitch, 0] });
    }
    out.push(...chunk(events));
  }
  return Uint8Array.from(out);
}

/** A file is accepted as MIDI only when it starts with the standard MIDI header. */
export const midiBytesOk = (bytes: Uint8Array): boolean => bytes.length >= 14 && bytes[0] === 0x4d && bytes[1] === 0x54 && bytes[2] === 0x68 && bytes[3] === 0x64 && bytes[7] === 6;
export const midiFileName = (title: string): string => `${title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'melodie'}.mid`;
