import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { ArrowUp, Loader2, Pause, Play, Trash2 } from "lucide-react";
import { signedUrl } from "@/lib/storage";
import { mediaClock } from "@/lib/chat-media";
import { useI18n } from "@/lib/i18n";
import { VOICE_MAX_MS, VOICE_MIN_MS, voiceType, voiceWave, waveBars, waveCount, type VoiceType } from "@/lib/voice";

export type VoiceClip = { blob: Blob; mime: string; ext: string; ms: number; wave: string };
export type VoiceProblem = "denied" | "unsupported" | "short";
type Phase = "idle" | "starting" | "recording" | "sending";
type Session = { stream: MediaStream; recorder: MediaRecorder; chunks: Blob[]; ctx: AudioContext | null; timer: number; levels: number[]; startedAt: number; type: VoiceType };
const LIVE_BARS = 34;
const HOLD_MS = 600;

/** Records one voice clip. The microphone is released the moment recording ends, sent or not. */
export function useVoiceRecorder(onClip: (clip: VoiceClip) => Promise<void>, onProblem: (kind: VoiceProblem) => void) {
  const [phase, setPhaseState] = useState<Phase>("idle");
  const [ms, setMs] = useState(0);
  const [live, setLive] = useState<number[]>([]);
  const phaseRef = useRef<Phase>("idle");
  const session = useRef<Session | null>(null);
  const attempt = useRef(0);
  const clip = useRef(onClip); clip.current = onClip;
  const problem = useRef(onProblem); problem.current = onProblem;
  const setPhase = (next: Phase) => { phaseRef.current = next; setPhaseState(next); };
  const release = () => {
    const s = session.current;
    session.current = null;
    if (!s) return;
    clearInterval(s.timer);
    s.stream.getTracks().forEach((t) => t.stop());
    void s.ctx?.close().catch(() => undefined);
  };
  const finish = useCallback((send: boolean) => {
    attempt.current++;
    const s = session.current;
    if (!s) { if (phaseRef.current === "starting") setPhase("idle"); return; }
    if (phaseRef.current !== "recording") return;
    const elapsed = Math.min(VOICE_MAX_MS, performance.now() - s.startedAt);
    clearInterval(s.timer);
    let done = false;
    const end = async () => {
      if (done) return;
      done = true;
      release();
      const blob = new Blob(s.chunks, { type: s.type.mime });
      if (!send) { setPhase("idle"); return; }
      if (elapsed < VOICE_MIN_MS || !blob.size) { setPhase("idle"); problem.current("short"); return; }
      setPhase("sending");
      try { await clip.current({ blob, mime: s.type.mime, ext: s.type.ext, ms: Math.round(elapsed), wave: voiceWave(s.levels) }); }
      finally { setPhase("idle"); }
    };
    s.recorder.onstop = () => void end();
    setPhase(send ? "sending" : "idle");
    phaseRef.current = "sending";
    try { s.recorder.stop(); } catch { void end(); }
    // Some phones never report the stop: the microphone must still close.
    window.setTimeout(() => void end(), 1500);
  }, []);
  const start = useCallback(async () => {
    if (phaseRef.current !== "idle") return;
    const type = typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia ? null : voiceType((t) => MediaRecorder.isTypeSupported(t));
    if (!type) { problem.current("unsupported"); return; }
    const mine = ++attempt.current;
    setPhase("starting"); setMs(0); setLive([]);
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch { if (attempt.current === mine) { setPhase("idle"); problem.current("denied"); } return; }
    if (attempt.current !== mine) { stream.getTracks().forEach((t) => t.stop()); return; }
    try {
      const recorder = new MediaRecorder(stream, { mimeType: type.probe, audioBitsPerSecond: 48_000 });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      let ctx: AudioContext | null = null, analyser: AnalyserNode | null = null;
      try {
        ctx = new AudioContext();
        void ctx.resume();
        analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        ctx.createMediaStreamSource(stream).connect(analyser);
      } catch { analyser = null; }
      const samples = new Uint8Array(512);
      recorder.start();
      const startedAt = performance.now();
      const levels: number[] = [];
      const timer = window.setInterval(() => {
        const elapsed = performance.now() - startedAt;
        let level = 0.1;
        if (analyser) {
          analyser.getByteTimeDomainData(samples);
          let sum = 0;
          for (const v of samples) { const x = (v - 128) / 128; sum += x * x; }
          level = Math.min(1, Math.sqrt(sum / samples.length) * 4);
        }
        levels.push(level);
        setMs(elapsed);
        setLive(levels.slice(-LIVE_BARS));
        if (elapsed >= VOICE_MAX_MS) finish(true);
      }, 80);
      session.current = { stream, recorder, chunks, ctx, timer, levels, startedAt, type };
      setPhase("recording");
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      setPhase("idle");
      problem.current("unsupported");
    }
  }, [finish]);
  /** Lifting the finger after holding sends; a short tap keeps recording until Send or the bin. */
  const lift = useCallback(() => {
    const s = session.current;
    if (s && phaseRef.current === "recording" && performance.now() - s.startedAt >= HOLD_MS) finish(true);
  }, [finish]);
  useEffect(() => () => {
    attempt.current++;
    const s = session.current;
    if (s) { s.recorder.onstop = null; try { s.recorder.stop(); } catch { /* already stopped */ } }
    release();
  }, []);
  return { phase, ms, live, start, lift, send: () => finish(true), cancel: () => finish(false) };
}

export function VoiceRecorderBar({ voice }: { voice: ReturnType<typeof useVoiceRecorder> }) {
  const ru = useI18n().lang === "ru";
  const waiting = voice.phase !== "recording";
  return <div className="voice-bar" role="group" aria-label={ru ? "Запись голосового сообщения" : "Înregistrare mesaj vocal"}>
    <button type="button" className="voice-trash" disabled={voice.phase === "sending"} aria-label={ru ? "Удалить запись" : "Șterge înregistrarea"} onClick={voice.cancel}><Trash2 /></button>
    <div className="voice-live" aria-hidden="true">
      {Array.from({ length: LIVE_BARS }, (_, i) => {
        const level = voice.live[voice.live.length - LIVE_BARS + i];
        return level === undefined ? <i key={i} data-dot="" /> : <i key={i} style={{ height: `${Math.max(4, Math.round(level * 32))}px` }} />;
      })}
    </div>
    <span className="voice-time" role="timer">{mediaClock(voice.ms / 1000)}</span>
    <button type="button" className="voice-go" disabled={waiting} aria-label={ru ? "Отправить голосовое сообщение" : "Trimite mesajul vocal"} onClick={voice.send}>{waiting ? <Loader2 className="animate-spin" /> : <ArrowUp />}</button>
  </div>;
}

let nowPlaying: HTMLAudioElement | null = null;
const RATES = [1, 1.5, 2];

/** Voice message bubble: play/pause, tap the wave to jump, speed while listening. Only one plays at a time. */
export function VoiceBubble({ path, ms, wave }: { path: string; ms: number | null; wave: string | null }) {
  const ru = useI18n().lang === "ru";
  const audio = useRef<HTMLAudioElement | null>(null);
  const signedAt = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [frac, setFrac] = useState(0);
  const [rate, setRate] = useState(1);
  const total = (ms ?? 0) / 1000;
  const bars = useMemo(() => waveBars(wave, waveCount(ms)), [wave, ms]);
  const length = () => { const a = audio.current; return a && Number.isFinite(a.duration) && a.duration > 0 ? a.duration : total; };
  const load = useCallback(async () => {
    const url = await signedUrl("chat-images", path).catch(() => null);
    if (!url) return null;
    const a = audio.current ?? new Audio();
    if (!audio.current) {
      a.preload = "auto";
      a.onplay = () => setPlaying(true);
      a.onpause = () => setPlaying(false);
      a.onended = () => { setPlaying(false); setFrac(0); a.currentTime = 0; };
      audio.current = a;
    }
    const at = a.currentTime;
    a.src = url;
    if (at) a.currentTime = at;
    signedAt.current = Date.now();
    return a;
  }, [path]);
  // The link is prepared ahead so the first tap plays at once.
  useEffect(() => { void load(); }, [load]);
  useEffect(() => () => { const a = audio.current; if (a) { a.pause(); a.removeAttribute("src"); a.load(); if (nowPlaying === a) nowPlaying = null; } }, []);
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const step = () => { const a = audio.current, d = length(); if (a && d) setFrac(Math.min(1, a.currentTime / d)); frame = requestAnimationFrame(step); };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);
  async function toggle(e: MouseEvent) {
    e.stopPropagation();
    let a = audio.current;
    if (a && !a.paused) { a.pause(); return; }
    setBusy(true); setFailed(false);
    try {
      // Private links live ten minutes: renew an old one before playing.
      if (!a || Date.now() - signedAt.current > 480_000) a = await load();
      if (!a) throw Error("link");
      if (nowPlaying && nowPlaying !== a) nowPlaying.pause();
      nowPlaying = a;
      a.playbackRate = rate;
      try { await a.play(); }
      catch { a = await load(); if (!a) throw Error("link"); a.playbackRate = rate; await a.play(); }
    } catch { setFailed(true); } finally { setBusy(false); }
  }
  function seek(e: MouseEvent<HTMLDivElement>) {
    e.stopPropagation();
    const box = e.currentTarget.getBoundingClientRect();
    const to = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    const a = audio.current, d = length();
    if (!a || !d) return;
    try { a.currentTime = to * d; setFrac(to); } catch { /* not seekable yet */ }
  }
  function speed(e: MouseEvent) {
    e.stopPropagation();
    const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length] ?? 1;
    setRate(next);
    if (audio.current) audio.current.playbackRate = next;
  }
  const shown = playing || frac > 0 ? Math.max(0, total * (1 - frac)) : total;
  return <div className="voice-msg" data-playing={playing}>
    <button type="button" className="voice-play" onClick={(e) => void toggle(e)} aria-label={playing ? (ru ? "Пауза" : "Pauză") : (ru ? "Прослушать голосовое сообщение" : "Ascultă mesajul vocal")}>
      {busy ? <Loader2 className="animate-spin" /> : playing ? <Pause /> : <Play />}
    </button>
    <div className="voice-wave" role="slider" aria-label={ru ? "Перемотка" : "Derulare"} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(frac * 100)} onClick={seek}>
      {bars.map((v, i) => <i key={i} data-on={(i + 0.5) / bars.length <= frac} style={{ height: `${Math.max(3, Math.round(v * 30))}px` }} />)}
    </div>
    {playing || frac > 0
      ? <button type="button" className="voice-rate" onClick={speed} aria-label={ru ? "Скорость" : "Viteză"}>{rate}×</button>
      : null}
    <span className="voice-len">{mediaClock(shown)}</span>
    {failed && <span className="voice-fail" role="alert">{ru ? "Не удалось воспроизвести" : "Nu s-a putut reda"}</span>}
  </div>;
}
