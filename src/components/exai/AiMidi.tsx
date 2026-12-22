import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Eye, Music, Play, Square } from 'lucide-react';
import { toast } from 'sonner';
import { APP_AGENT } from '@/lib/exai-account';
import { MIDI_MIME, aiMidis, midiBeats, midiBytes, midiFileName, midiNoteCount, midiSong, type AiMidi, type MidiSong } from '@/lib/ex-midi';
import { GlassOverlay } from './GlassOverlay';
import type { Words } from './GuestAi';

const COLORS = ['#2563eb', '#db2777', '#16a34a', '#ea580c', '#7c3aed', '#0891b2', '#ca8a04', '#dc2626'];

/** The MIDI files an answer wrote, each as a card that opens the notes, plays them and downloads the real file. */
export function AiMidis({ body, T }: { body: string; T: Words }) {
  const files = useMemo(() => aiMidis(body), [body]);
  const [open, setOpen] = useState<number | null>(null);
  const shown = open === null ? null : files[open] ?? null;
  if (!files.length) return null;
  return <div className="exdoc-list">
    {files.map((file, index) => <button key={`${file.title}-${index}`} type="button" className="exdoc-card" data-kind="midi" onClick={() => setOpen(index)}>
      <span className="exdoc-mark"><Music aria-hidden="true" /></span>
      <span className="exdoc-text"><strong>{file.title}</strong><small>MIDI · {T('Apasă pentru a asculta', 'Нажми, чтобы послушать', 'Tap to listen')}</small></span>
      <Eye aria-hidden="true" className="exdoc-eye" />
    </button>)}
    {shown && <MidiSheet key={open} file={shown} T={T} onClose={() => setOpen(null)} />}
  </div>;
}

/** Plays the notes with simple built-in sounds, only so the person hears the idea before opening FL Studio. */
function playSong(song: MidiSong): { audio: AudioContext; seconds: number } {
  const audio = new AudioContext();
  const beat = 60 / song.tempo;
  const out = audio.createDynamicsCompressor();
  out.connect(audio.destination);
  const hiss = audio.createBuffer(1, Math.round(audio.sampleRate * 0.4), audio.sampleRate);
  const grain = hiss.getChannelData(0);
  for (let at = 0; at < grain.length; at += 1) grain[at] = Math.random() * 2 - 1;
  const begin = audio.currentTime + 0.12;
  for (const track of song.tracks) for (const note of track.notes) {
    const when = begin + note.start * beat;
    const loud = (note.velocity / 127) * 0.28;
    const level = audio.createGain();
    level.connect(out);
    if (track.drums && note.pitch !== 36 && note.pitch !== 41 && note.pitch !== 45 && note.pitch !== 47 && note.pitch !== 50) {
      // Snares, claps, hats and cymbals are short bursts of noise.
      const long = note.pitch === 46 || note.pitch === 49 || note.pitch === 51 ? 0.3 : note.pitch === 38 || note.pitch === 39 ? 0.16 : 0.05;
      const source = audio.createBufferSource();
      const filter = audio.createBiquadFilter();
      filter.type = 'highpass'; filter.frequency.value = note.pitch === 38 || note.pitch === 39 || note.pitch === 37 ? 1400 : 7000;
      source.buffer = hiss; source.connect(filter); filter.connect(level);
      level.gain.setValueAtTime(loud, when); level.gain.exponentialRampToValueAtTime(0.001, when + long);
      source.start(when); source.stop(when + long + 0.02);
      continue;
    }
    const voice = audio.createOscillator();
    voice.connect(level);
    if (track.drums) {
      // Kick and toms: a tone that falls quickly.
      const top = note.pitch === 36 ? 150 : 110 + (note.pitch - 41) * 12;
      voice.type = 'sine';
      voice.frequency.setValueAtTime(top, when); voice.frequency.exponentialRampToValueAtTime(note.pitch === 36 ? 45 : top / 2, when + 0.14);
      level.gain.setValueAtTime(loud * 2.4, when); level.gain.exponentialRampToValueAtTime(0.001, when + 0.26);
      voice.start(when); voice.stop(when + 0.3);
      continue;
    }
    const length = Math.max(0.06, note.length * beat);
    voice.type = note.pitch < 48 ? 'sawtooth' : 'triangle';
    voice.frequency.value = 440 * 2 ** ((note.pitch - 69) / 12);
    const peak = note.pitch < 48 ? loud * 0.8 : loud;
    level.gain.setValueAtTime(0.0001, when); level.gain.linearRampToValueAtTime(peak, when + 0.012);
    level.gain.setValueAtTime(peak, when + Math.max(0.02, length - 0.04)); level.gain.linearRampToValueAtTime(0.0001, when + length);
    voice.start(when); voice.stop(when + length + 0.02);
  }
  return { audio, seconds: midiBeats(song) * beat + 0.4 };
}

function MidiSheet({ file, T, onClose }: { file: AiMidi; T: Words; onClose: () => void }) {
  const song = useMemo(() => midiSong(file.source), [file.source]);
  const blob = useMemo(() => new Blob([midiBytes(song) as BlobPart], { type: MIDI_MIME }), [song]);
  const beats = Math.max(4, Math.ceil(midiBeats(song) / 4) * 4);
  const pitches = song.tracks.flatMap((track) => track.notes.map((note) => note.pitch));
  const low = Math.min(...pitches) - 1, high = Math.max(...pitches) + 2;
  const [playing, setPlaying] = useState(false);
  const [saving, setSaving] = useState(false);
  const live = useRef<{ audio: AudioContext; timer: number } | null>(null);
  const stop = () => { const now = live.current; live.current = null; if (now) { clearTimeout(now.timer); void now.audio.close(); } setPlaying(false); };
  useEffect(() => () => { const now = live.current; live.current = null; if (now) { clearTimeout(now.timer); void now.audio.close(); } }, []);
  const play = () => {
    if (live.current) { stop(); return; }
    try {
      const { audio, seconds } = playSong(song);
      live.current = { audio, timer: window.setTimeout(stop, seconds * 1000) };
      setPlaying(true);
    } catch { toast.error(T('Sunetul nu a putut porni pe acest telefon.', 'Звук не запустился на этом телефоне.', 'Sound could not start on this phone.')); }
  };
  const name = midiFileName(file.title);
  const problem = () => toast.error(T('Fișierul nu a putut fi salvat. Încearcă din nou.', 'Не удалось сохранить файл. Попробуй ещё раз.', 'The file could not be saved. Try again.'));
  const save = async () => {
    if (saving) return;
    if (!navigator.userAgent.includes(APP_AGENT)) { const { deliverFile } = await import('@/lib/ex-doc-build'); void deliverFile(blob, name).catch(problem); return; }
    // The EX AI app cannot save files itself: the file is kept for ten minutes and the phone browser downloads it.
    setSaving(true);
    try {
      const reply = await fetch('/api/ex-ai-account-doc', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/octet-stream', 'x-doc-kind': 'mid', 'x-file-name': encodeURIComponent(file.title.slice(0, 60)) }, body: blob });
      if (reply.status === 429) { toast.error(T('Ai descărcat destule fișiere azi. Încearcă mâine.', 'Сегодня скачано достаточно файлов. Попробуй завтра.', 'You have downloaded enough files today. Try again tomorrow.')); return; }
      const url = reply.ok ? (await reply.json() as { url?: unknown }).url : null;
      if (typeof url !== 'string') { problem(); return; }
      window.location.href = url;
    } catch { problem(); } finally { setSaving(false); }
  };
  return <GlassOverlay label={file.title} closeLabel={T('Înapoi', 'Назад', 'Back')} onClose={onClose}>
    <div className="exglass-body exmidi">
      <div className="exmidi-facts"><span>{song.tempo} BPM</span><span>{T(`${beats / 4} măsuri`, `${beats / 4} тактов`, `${beats / 4} bars`)}</span><span>{T(`${midiNoteCount(song)} note`, `${midiNoteCount(song)} нот`, `${midiNoteCount(song)} notes`)}</span></div>
      <div className="exmidi-roll" data-playing={playing || undefined} style={{ '--exmidi-time': `${(beats * 60) / song.tempo}s` } as React.CSSProperties}>
        <svg viewBox={`0 0 ${beats} ${high - low}`} preserveAspectRatio="none" role="img" aria-label={T('Notele fișierului', 'Ноты файла', 'The notes of the file')}>
          {Array.from({ length: beats / 4 + 1 }, (_, bar) => <line key={bar} x1={bar * 4} x2={bar * 4} y1={0} y2={high - low} className="exmidi-bar" />)}
          {song.tracks.map((track, index) => track.notes.map((note, at) => <rect key={`${index}-${at}`} x={note.start} y={high - note.pitch - 1} width={Math.max(0.08, note.length - 0.03)} height={0.9} rx={0.12} fill={COLORS[index % COLORS.length]} />))}
        </svg>
        <i aria-hidden="true" />
      </div>
      <ul className="exmidi-tracks">
        {song.tracks.map((track, index) => <li key={`${track.name}-${index}`}><b style={{ background: COLORS[index % COLORS.length] }} /><strong>{track.name}</strong><small>{T(`${track.notes.length} note`, `${track.notes.length} нот`, `${track.notes.length} notes`)}</small></li>)}
      </ul>
      <p className="exfb-note">{T('Sunetul de aici este doar de probă. În FL Studio tragi fișierul în proiect și alegi instrumentul tău pe fiecare pistă.', 'Звук здесь только для пробы. В FL Studio перетащи файл в проект и выбери свой инструмент на каждой дорожке.', 'The sound here is only a preview. In FL Studio drag the file into the project and pick your own instrument for each track.')}</p>
    </div>
    <footer className="exdoc-bar">
      <button type="button" className="exglass-pill" aria-pressed={playing} onClick={play}>{playing ? <Square aria-hidden="true" /> : <Play aria-hidden="true" />}{playing ? T('Oprește', 'Стоп', 'Stop') : T('Ascultă', 'Слушать', 'Listen')}</button>
      <button type="button" className="exglass-pill exfb-main" disabled={saving} onClick={() => void save()}><Download aria-hidden="true" />{saving ? T('Se salvează…', 'Сохранение…', 'Saving…') : T('Descarcă MIDI', 'Скачать MIDI', 'Download MIDI')}</button>
    </footer>
  </GlassOverlay>;
}
