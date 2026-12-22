import { describe, expect, it } from 'vitest';
import { aiMidis, midiBeats, midiBytes, midiBytesOk, midiFileName, midiPitch, midiShownBody, midiSong, midiWriting } from '@/lib/ex-midi';

const ANSWER = 'Uite basul.\n\n:::midi Bas în La minor\ntempo 124\ntrack Bas | bass\n0 A1 0.5\n0.5 A1 0.5 90\n1 C2 1\ntrack Acorduri | pad\n0 A3+C4+E4 4\ntrack Tobe | drums\n0 kick 0.25\n1 snare 0.25\n:::\n\nSpor!';

describe('MIDI files written in an answer', () => {
  it('finds a finished file and hides its block from the text', () => {
    expect(aiMidis(ANSWER).map((item) => item.title)).toEqual(['Bas în La minor']);
    expect(midiShownBody(ANSWER)).toBe('Uite basul.\n\nSpor!');
    expect(midiWriting(ANSWER)).toBe(false);
  });
  it('does not show a file that is still being written or has no notes', () => {
    const half = 'Scriu.\n:::midi Bas\ntempo 120\n0 C2 1';
    expect(aiMidis(half)).toEqual([]);
    expect(midiWriting(half)).toBe(true);
    expect(aiMidis(':::midi Gol\ntempo 120\n:::')).toEqual([]);
  });
  it('reads note names with middle C as 60, drum names and plain numbers', () => {
    expect(midiPitch('C4')).toBe(60);
    expect(midiPitch('A1')).toBe(33);
    expect(midiPitch('F#2')).toBe(42);
    expect(midiPitch('Bb1')).toBe(34);
    expect(midiPitch('kick', true)).toBe(36);
    expect(midiPitch('H9')).toBeNull();
    expect(midiPitch('200')).toBeNull();
  });
  it('reads the tempo, the tracks, chords and loudness', () => {
    const song = midiSong(aiMidis(ANSWER)[0]?.source ?? '');
    expect(song.tempo).toBe(124);
    expect(song.tracks.map((track) => [track.name, track.drums, track.program, track.notes.length])).toEqual([['Bas', false, 33, 3], ['Acorduri', false, 89, 3], ['Tobe', true, 0, 2]]);
    expect(song.tracks[0]?.notes[1]).toEqual({ start: 0.5, length: 0.5, pitch: 33, velocity: 90 });
    expect(midiBeats(song)).toBe(4);
  });
  it('builds a standard MIDI file with the tempo, every track and drums on channel 10', () => {
    const bytes = midiBytes(midiSong('tempo 120\ntrack Bas | bass\n0 A1 1\ntrack Tobe | drums\n0 kick 1'));
    expect(midiBytesOk(bytes)).toBe(true);
    expect([...bytes.slice(8, 14)]).toEqual([0, 1, 0, 3, 1, 224]);
    const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join(' ');
    expect(hex).toContain('ff 51 03 07 a1 20');
    expect(hex).toContain('90 21 64');
    expect(hex).toContain('83 60 80 21 00');
    expect(hex).toContain('99 24 64');
    expect(midiBytesOk(new Uint8Array(20))).toBe(false);
  });
  it('names the file safely', () => {
    expect(midiFileName('Bas: La/minor?')).toBe('Bas La minor.mid');
    expect(midiFileName('')).toBe('melodie.mid');
  });
});
