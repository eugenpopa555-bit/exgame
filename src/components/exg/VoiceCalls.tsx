import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { createPortal } from 'react-dom';
import { Mic, MicOff, Phone, PhoneOff, Volume2, Video, VideoOff, SwitchCamera, AudioLines, ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import type { IAgoraRTCClient, IMicrophoneAudioTrack, ICameraVideoTrack, IRemoteAudioTrack, IRemoteVideoTrack } from 'agora-rtc-sdk-ng';
import { voiceAction, type VoiceCall } from '@/lib/voice.functions';
import { callMediaReady, callDuration, setCallNoise } from '@/lib/call-media';
import { supabase } from '@/integrations/supabase/client';
import { NativeCalls, hasNativeCalls } from '@/lib/native-calls';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { StoredAvatar } from './Img';
import outgoing from '@/assets/call-outgoing.mp3.asset.json';
import incoming from '@/assets/call-incoming.mp3.asset.json';

const Context = createContext<{ start: (peer: string, kind?: 'audio' | 'video') => void; busy: boolean }>({ start: () => {}, busy: false });
export const useVoiceCalls = () => useContext(Context);

export function VoiceCallsProvider({ children }: { children: ReactNode }) {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const action = useServerFn(voiceAction);
  const [call, setCall] = useState<VoiceCall | null>(null);
  const current = useRef<VoiceCall | null>(null);
  const [busy, setBusy] = useState(false);
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [remoteVideo, setRemoteVideo] = useState<IRemoteVideoTrack | null>(null);
  const [localVideo, setLocalVideo] = useState<ICameraVideoTrack | null>(null);
  const [noise, setNoise] = useState(true);
  const [noiseSupported, setNoiseSupported] = useState(false);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [minimized, setMinimized] = useState(false);
  const [outputs, setOutputs] = useState<MediaDeviceInfo[]>([]);
  const [output, setOutput] = useState('default');
  const remoteNode = useRef<HTMLDivElement>(null);
  const localNode = useRef<HTMLDivElement>(null);
  const rtc = useRef<IAgoraRTCClient | null>(null);
  const mic = useRef<IMicrophoneAudioTrack | null>(null);
  const camera = useRef<ICameraVideoTrack | null>(null);
  const audio = useRef<IRemoteAudioTrack | null>(null);
  const ring = useRef<HTMLAudioElement | null>(null);
  const locked = useRef(false);
  const pendingEnd = useRef<string | null>(null);
  const teardown = useRef<() => void>(() => {});
  const generation = useRef(0);
  const [native, setNative] = useState(false);
  const pendingAccept = useRef<string | null>(null);
  const update = (next: VoiceCall | null) => {
    if (current.current && (!next || next.id !== current.current.id) && hasNativeCalls()) void NativeCalls.dismiss({ callId: current.current.id }).catch(() => {});
    current.current = next; setCall(next);
    if (next && pendingAccept.current === next.id && next.status === 'ringing') { pendingAccept.current = null; void change('accept'); }
  };
  useEffect(() => { setNative(hasNativeCalls()); }, []);
  // Prepare the same media element on an earlier app gesture, before an incoming call.
  // Safari still controls autoplay; native Android notifications ring independently.
  useEffect(() => {
    if (native || !userId) return;
    let prepared = false;
    const prepare = () => {
      if (prepared || current.current) return;
      const player = ring.current ?? new Audio(incoming.url);
      ring.current = player;
      player.src = incoming.url; player.volume = 0;
      void player.play().then(() => {
        prepared = true;
        if (!current.current) { player.pause(); player.currentTime = 0; }
        player.volume = 1;
      }).catch(() => { player.volume = 1; });
    };
    window.addEventListener('pointerdown', prepare);
    window.addEventListener('keydown', prepare);
    return () => { window.removeEventListener('pointerdown', prepare); window.removeEventListener('keydown', prepare); };
  }, [native, userId]);
  const stopRing = () => { ring.current?.pause(); if (ring.current) ring.current.currentTime = 0; };
  const errorText = (error: unknown) => {
    const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : '';
    if (/PERMISSION|NOT_ALLOWED/.test(code) || (error instanceof Error && error.name === 'NotAllowedError')) return ru ? 'Разреши микрофон и камеру в настройках телефона.' : 'Permite microfonul și camera în setările telefonului.';
    return ru ? 'Не удалось подключить звонок. Проверь интернет.' : 'Nu s-a putut conecta apelul. Verifică internetul.';
  };
  const finish = () => { stopRing(); teardown.current(); update(null); setMinimized(false); };

  useEffect(() => {
    if (!userId) { finish(); return; }
    let stopped = false, polling = false;
    const poll = async () => {
      if (polling || locked.current) return;
      polling = true;
      try {
        if (pendingEnd.current) {
          const id = pendingEnd.current;
          await action({ data: { action: 'end', id } });
          if (pendingEnd.current === id) pendingEnd.current = null;
        }
        const id = current.current?.id;
        const result = await action({ data: { action: 'poll', id } });
        if (stopped || locked.current || current.current?.id !== id) return;
        const next = result.call;
        if (next && !['ringing','accepted'].includes(next.status)) {
          if (next.status === 'declined') toast(ru ? 'Звонок отклонён' : 'Apel refuzat');
          if (next.status === 'missed') toast(ru ? 'Пропущенный звонок' : 'Apel pierdut');
          finish();
        } else update(next);
      } catch { /* No replay of call creation on ambiguous failures. */ }
      finally { polling = false; }
    };
    void poll();
    const timer = setInterval(() => void poll(), 2500);
    const channel = supabase.channel(`calls-${userId}-${Date.now()}`).on('postgres_changes', { event: '*', schema: 'public', table: 'voice_calls' }, () => void poll()).subscribe();
    const visible = () => { if (document.visibilityState === 'visible') void poll(); };
    document.addEventListener('visibilitychange', visible);
    return () => { stopped = true; clearInterval(timer); document.removeEventListener('visibilitychange', visible); void supabase.removeChannel(channel); };
  }, [userId, action, ru]);

  useEffect(() => {
    if (!native || !userId) return;
    const handle = async (e: { action?: string; callId?: string }) => {
      if (!e.callId) return;
      if (e.action === 'decline') { pendingEnd.current = null; try { await action({ data: { action: 'decline', id: e.callId } }); } catch { /* already handled natively */ } return; }
      if (e.action === 'accept') {
        pendingAccept.current = e.callId;
        try { const result = await action({ data: { action: 'poll', id: e.callId } }); if (result.call) update(result.call); } catch { /* next poll retries */ }
      }
    };
    void NativeCalls.getPending().then(handle).catch(() => {});
    const sub = NativeCalls.addListener('callAction', e => void handle(e));
    return () => { void sub.then(h => h.remove()); };
  }, [native, userId]);

  useEffect(() => {
    if (call?.status !== 'ringing') { stopRing(); return; }
    const ringing = ring.current ?? new Audio();
    ring.current = ringing;
    ringing.src = call.callerId === userId ? outgoing.url : incoming.url;
    ringing.volume = 1;
    ringing.loop = true;
    const play = () => { void ringing.play().then(() => setSoundBlocked(false)).catch(() => setSoundBlocked(true)); };
    play();
    window.addEventListener('pointerdown', play);
    let notice: Notification | null = null;
    if (call.callerId !== userId && document.visibilityState === 'hidden' && 'Notification' in window && Notification.permission === 'granted') {
      notice = new Notification('EX GAMING', { body: `${call.nickname ?? 'EX'} · ${ru ? 'Входящий звонок' : 'Apel primit'}`, tag: call.id });
      notice.onclick = () => { window.focus(); setMinimized(false); notice?.close(); };
    }
    return () => { window.removeEventListener('pointerdown', play); ringing.pause(); notice?.close(); setSoundBlocked(false); };
  }, [call?.id, call?.status, userId]);

  useEffect(() => {
    if (!call || call.status !== 'accepted' || !userId) return;
    const id = call.id;
    let stopped = false, published = false, subscribed = false, reported = false;
    let localClient: IAgoraRTCClient | null = null;
    let localMic: IMicrophoneAudioTrack | null = null;
    let localCamera: ICameraVideoTrack | null = null;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const dispose = () => {
      if (stopped) return;
      stopped = true; generation.current++; clearTimeout(timeout);
      localMic?.close(); camera.current?.close(); localCamera?.close(); audio.current?.stop();
      localClient?.removeAllListeners(); void localClient?.leave().catch(() => {});
      mic.current = null; camera.current = null; audio.current = null; rtc.current = null;
      setConnected(false); setReconnecting(false); setLocalVideo(null); setRemoteVideo(null); setCameraOn(false);
    };
    teardown.current = dispose;
    const terminate = () => {
      if (stopped) return;
      pendingEnd.current = id;
      finish();
      void action({ data: { action: 'end', id } }).then(() => { if (pendingEnd.current === id) pendingEnd.current = null; }).catch(() => {});
    };
    timeout = setTimeout(() => { if (!stopped) { toast.error(errorText(null)); terminate(); } }, 45000);
    setMuted(false); setConnected(false); setNoise(true); setMinimized(false);
    const ready = () => {
      if (stopped || !localClient) return;
      const ok = callMediaReady(published, subscribed, localClient.connectionState);
      setConnected(ok);
      if (ok) {
        clearTimeout(timeout); setReconnecting(false);
        if (!reported) { reported = true; void action({ data: { action: 'joined', id } }).then(result => { if (!stopped && current.current?.id === id) update(result.call); }).catch(() => { reported = false; }); }
      }
    };
    const connectNative = async () => {
      const subs = await Promise.all([
        NativeCalls.addListener('connected', () => { if (stopped) return; clearTimeout(timeout); setConnected(true); if (!reported) { reported = true; void action({ data: { action: 'joined', id } }).then(r => { if (!stopped && current.current?.id === id) update(r.call); }).catch(() => { reported = false; }); } }),
        NativeCalls.addListener('ended', () => terminate()),
        NativeCalls.addListener('tokenWillExpire', async () => { try { const r = await action({ data: { action: 'join', id } }); if (!stopped && r.access) await NativeCalls.renewToken({ token: r.access.token }); } catch { if (!stopped) terminate(); } }),
      ]);
      const previous = teardown.current;
      teardown.current = () => { subs.forEach(h => void h.remove()); void NativeCalls.leave().catch(() => {}); previous(); };
      try {
        const result = await action({ data: { action: 'join', id } });
        if (stopped || !result.access) throw Error('Missing access');
        await NativeCalls.join({ ...result.access, video: call.mediaKind === 'video', nickname: call.nickname ?? 'EX', lang });
      } catch (error) { if (!stopped) { toast.error(errorText(error)); terminate(); } }
    };
    const connect = async () => {
      if (native) return connectNative();
      try {
        const [{ default: Agora }, result] = await Promise.all([import('agora-rtc-sdk-ng'), action({ data: { action: 'join', id } })]);
        if (stopped) return;
        if (!result.access) throw Error('Missing access');
        Agora.setLogLevel(3);
        localClient = Agora.createClient({ mode: 'rtc', codec: 'vp8' });
        rtc.current = localClient;
        const client = localClient;
        if (result.access.proxy) client.startProxyServer(5);
        client.on('user-published', async (remote, media) => {
          if (stopped || (media !== 'audio' && media !== 'video')) return;
          console.info('[EX call remote]', media);
          try {
            await client.subscribe(remote, media);
            if (stopped) return;
            if (media === 'audio') { audio.current = remote.audioTrack ?? null; remote.audioTrack?.play(); subscribed = !!remote.audioTrack; ready(); }
            else setRemoteVideo(remote.videoTrack ?? null);
          } catch { if (!stopped) toast.error(errorText(null)); }
        });
        client.on('user-unpublished', (_remote, media) => { if (!stopped && media === 'video') setRemoteVideo(null); });
        client.on('user-left', (_remote, reason) => {
          if (stopped) return;
          if (reason === 'Quit') terminate();
          else { subscribed = false; setConnected(false); setReconnecting(true); }
        });
        client.on('connection-state-change', (state, _previous, reason) => {
          if (stopped) return;
          console.info('[EX call state]', state, reason ?? '');
          if (state === 'RECONNECTING' || state === 'DISCONNECTING') { setConnected(false); setReconnecting(true); }
          if (state === 'CONNECTED') ready();
          if (state === 'DISCONNECTED' && reason) { toast.error(errorText(null)); terminate(); }
        });
        const renew = async () => {
          try { const renewed = await action({ data: { action: 'join', id } }); if (!stopped && renewed.access) await client.renewToken(renewed.access.token); }
          catch { if (!stopped) terminate(); }
        };
        client.on('token-privilege-will-expire', renew);
        client.on('token-privilege-did-expire', renew);
        await client.join(result.access.appId, result.access.channel, result.access.token, result.access.uid);
        console.info('[EX call joined]');
        if (stopped) { await client.leave(); return; }
        localMic = await Agora.createMicrophoneAudioTrack({ encoderConfig: 'speech_standard', AEC: true, AGC: true, ANS: true });
        console.info('[EX call microphone]');
        if (stopped) { localMic.close(); await client.leave(); return; }
        mic.current = localMic;
        setNoiseSupported('noiseSuppression' in localMic.getMediaStreamTrack().getSettings());
        await client.publish(localMic);
        console.info('[EX call published]');
        if (stopped) return;
        published = true; ready();
        if (call.mediaKind === 'video') {
          localCamera = await Agora.createCameraVideoTrack({ encoderConfig: '480p_1', facingMode: 'user', optimizationMode: 'motion' });
          if (stopped) { localCamera.close(); return; }
          camera.current = localCamera; setLocalVideo(localCamera); setCameraOn(true);
          await client.publish(localCamera);
        }
        if ('setSinkId' in HTMLMediaElement.prototype) setOutputs(await Agora.getPlaybackDevices());
      } catch (error) { if (!stopped) { const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : 'UNKNOWN'; console.warn('[EX call failure]', /^[A-Z_0-9]+$/.test(code) ? code : 'UNKNOWN'); toast.error(errorText(error)); terminate(); } }
    };
    void connect();
    return dispose;
  }, [call?.id, call?.status, userId, action, native]);

  useEffect(() => {
    if (!call?.connectedAt) { setSeconds(0); return; }
    const tick = () => setSeconds(callDuration(call.connectedAt, Date.now()));
    tick(); const timer = setInterval(tick, 1000); return () => clearInterval(timer);
  }, [call?.connectedAt]);
  useEffect(() => { if (remoteVideo && remoteNode.current && !minimized) remoteVideo.play(remoteNode.current, { fit: 'contain' }); return () => remoteVideo?.stop(); }, [remoteVideo, minimized]);
  useEffect(() => { if (localVideo && localNode.current && !minimized && cameraOn) localVideo.play(localNode.current, { fit: 'contain', mirror: true }); return () => localVideo?.stop(); }, [localVideo, minimized, cameraOn]);
  useEffect(() => () => { stopRing(); teardown.current(); }, []);

  async function change(kind: 'accept' | 'decline' | 'end') {
    const active = current.current;
    if (!active || locked.current) return;
    locked.current = true; setBusy(true);
    if (kind !== 'accept') { pendingEnd.current = active.id; finish(); }
    try {
      if (kind === 'accept' && !native) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: active.mediaKind === 'video' });
        stream.getTracks().forEach(track => track.stop());
        stopRing();
      }
      const result = await action({ data: { action: kind, id: active.id } });
      if (kind === 'accept') { stopRing(); update(result.call); }
      else pendingEnd.current = null;
    } catch (error) { toast.error(errorText(error)); }
    finally { locked.current = false; setBusy(false); }
  }
  async function start(peer: string, kind: 'audio' | 'video' = 'audio') {
    if (locked.current || current.current || pendingEnd.current) return;
    locked.current = true; setBusy(true);
    try {
      if (native) { const result = await action({ data: { action: 'start', peer, kind } }); setMinimized(false); update(result.call); return; }
      const ringing = ring.current ?? new Audio(outgoing.url); ring.current = ringing;
      // Unlock the supplied ringtone from the initiating gesture, before awaiting permissions.
      ringing.volume = 0; void ringing.play().then(() => { ringing.pause(); ringing.currentTime = 0; ringing.volume = 1; }).catch(() => { ringing.volume = 1; });
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: kind === 'video' });
      stream.getTracks().forEach(track => track.stop());
      const result = await action({ data: { action: 'start', peer, kind } }); setMinimized(false); update(result.call);
    } catch (error) { toast.error(error instanceof Error && /deja|уже/.test(error.message) ? error.message : errorText(error)); }
    finally { locked.current = false; setBusy(false); }
  }
  async function toggleCamera() {
    if (busy || !rtc.current) return;
    setBusy(true);
    const epoch = generation.current;
    try {
      if (camera.current) { const next = !cameraOn; await camera.current.setEnabled(next); if (epoch === generation.current) setCameraOn(next); }
      else {
        const { default: Agora } = await import('agora-rtc-sdk-ng');
        const track = await Agora.createCameraVideoTrack({ encoderConfig: '480p_1', facingMode: 'user' });
        if (epoch !== generation.current || !rtc.current) { track.close(); return; }
        camera.current = track; await rtc.current.publish(track);
        if (epoch !== generation.current) { track.close(); return; }
        setLocalVideo(track); setCameraOn(true);
      }
    } catch (error) { toast.error(errorText(error)); }
    finally { setBusy(false); }
  }
  const receiving = call?.callerId !== userId;
  const title = call?.mediaKind === 'video' ? (ru ? 'Видеозвонок' : 'Apel video') : (ru ? 'Аудиозвонок' : 'Apel audio');
  const status = call?.status === 'ringing' ? (receiving ? (ru ? 'Входящий звонок' : 'Apel primit') : (ru ? 'Вызов…' : 'Se apelează…')) : reconnecting ? (ru ? 'Переподключение…' : 'Se reconectează…') : connected ? (ru ? 'Подключено' : 'Conectat') : (ru ? 'Подключение…' : 'Se conectează…');
  const control = (label: string) => ({ 'aria-label': label, title: label });
  return <Context.Provider value={{ start: (peer, kind) => void start(peer, kind), busy: busy || !!call }}>{children}
    {call && !(native && call.status === 'accepted') && createPortal(minimized ? <Button className="fixed right-4 top-4 z-[160] gap-3" onClick={() => setMinimized(false)}><Phone />{call.nickname} · {status}</Button> :
      <div className="exg-call-screen fixed inset-0 z-[160] flex flex-col bg-background text-foreground" role="dialog" aria-modal="true" aria-label={title}>
        {remoteVideo && <div ref={remoteNode} className="absolute inset-0" aria-label={ru ? 'Видео собеседника' : 'Video interlocutor'} />}
        <header className="exg-call-header relative z-10 flex items-center justify-between px-6 py-5">
          <span className="font-display text-sm text-secondary">EX GAMING</span>
          {call.status === 'accepted' && <Button variant="ghost" size="icon" {...control(ru ? 'Свернуть' : 'Minimizează')} onClick={() => setMinimized(true)}><ChevronDown /></Button>}
        </header>
        <main className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
          {!remoteVideo && <StoredAvatar bucket="avatars" path={call.avatar} fallback={(call.nickname ?? 'EX').slice(0,2)} className={`h-36 w-36 rounded-full border-2 border-secondary ${call.status === 'ringing' ? 'exg-call-ringing' : ''}`} />}
          {!remoteVideo && <h2 className="w-full max-w-lg break-words font-display text-2xl">{call.nickname ?? 'EX'}</h2>}
          <div className={`rounded-md px-4 py-2 ${remoteVideo ? 'bg-background/80' : ''}`}>
            <p className="text-sm text-secondary">{title}</p>
            <p role="status" className="mt-2 text-foreground">{status}</p>
            {call.connectedAt && <p className="mt-1 font-display text-xl tabular-nums">{Math.floor(seconds / 60).toString().padStart(2,'0')}:{(seconds % 60).toString().padStart(2,'0')}</p>}
          </div>
          {soundBlocked && <Button variant="outline" onClick={() => { void ring.current?.play().then(() => setSoundBlocked(false)).catch(() => {}); }}><Volume2 />{ru ? 'Включить звонок' : 'Pornește soneria'}</Button>}
        </main>
        {localVideo && cameraOn && <div ref={localNode} aria-label={ru ? 'Моя камера' : 'Camera mea'} className="exg-call-preview absolute right-4 top-24 z-20 h-40 w-28 touch-none overflow-hidden rounded-md border border-secondary bg-background" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.dataset['x'] = String(e.clientX - e.currentTarget.offsetLeft); e.currentTarget.dataset['y'] = String(e.clientY - e.currentTarget.offsetTop); }} onPointerMove={e => { const node = e.currentTarget; if (!node.hasPointerCapture(e.pointerId)) return; node.style.left = `${Math.max(0, Math.min(window.innerWidth - node.offsetWidth, e.clientX - Number(node.dataset['x'])))}px`; node.style.top = `${Math.max(0, Math.min(window.innerHeight - node.offsetHeight, e.clientY - Number(node.dataset['y'])))}px`; node.style.right = 'auto'; }} />}
        <footer className="exg-call-footer relative z-30 flex flex-col items-center gap-5 px-5 pb-8 pt-5">
          {call.status === 'accepted' && <div className="flex flex-wrap justify-center gap-4">
            <Button disabled={!mic.current || busy} variant={muted ? 'secondary' : 'outline'} size="icon" className="h-14 w-14 rounded-full" {...control(ru ? 'Микрофон' : 'Microfon')} aria-pressed={muted} onClick={() => { const next = !muted; void mic.current?.setMuted(next).then(() => setMuted(next)).catch(e => toast.error(errorText(e))); }}>{muted ? <MicOff /> : <Mic />}</Button>
            <Button disabled={!mic.current || busy} variant={cameraOn ? 'secondary' : 'outline'} size="icon" className="h-14 w-14 rounded-full" {...control(ru ? 'Камера' : 'Cameră')} aria-pressed={cameraOn} onClick={() => void toggleCamera()}>{cameraOn ? <Video /> : <VideoOff />}</Button>
            {cameraOn && <Button disabled={busy} variant="outline" size="icon" className="h-14 w-14 rounded-full" {...control(ru ? 'Сменить камеру' : 'Schimbă camera')} onClick={async () => { if (!camera.current || busy) return; setBusy(true); try { const { default: Agora } = await import('agora-rtc-sdk-ng'); const list = await Agora.getCameras(); const device = camera.current.getMediaStreamTrack().getSettings().deviceId; const next = list.find(d => d.deviceId !== device); if (next) await camera.current?.setDevice(next.deviceId); else toast(ru ? 'Другая камера недоступна' : 'Altă cameră indisponibilă'); } catch(e) { toast.error(errorText(e)); } finally { setBusy(false); } }}><SwitchCamera /></Button>}
            {noiseSupported && <Button disabled={busy} variant={noise ? 'secondary' : 'outline'} size="icon" className="h-14 w-14 rounded-full" {...control(ru ? 'Шумоподавление' : 'Reducerea zgomotului')} aria-pressed={noise} onClick={async () => { if (!mic.current) return; setBusy(true); try { await setCallNoise(mic.current.getMediaStreamTrack(), !noise); setNoise(!noise); } catch { setNoiseSupported(false); toast(ru ? 'Устройство не поддерживает переключение шумоподавления.' : 'Telefonul nu permite schimbarea reducerii zgomotului.'); } finally { setBusy(false); } }}><AudioLines /></Button>}
          </div>}
          {outputs.length > 0 && call.status === 'accepted' && <select aria-label={ru ? 'Аудиовыход' : 'Ieșire audio'} value={output} className="max-w-full rounded-md border border-border bg-background px-3 py-2 text-sm" onChange={async e => { const next = e.target.value; try { if (!audio.current) return; await audio.current.setPlaybackDevice(next); setOutput(next); } catch { toast(ru ? 'Выбери аудиовыход в настройках телефона.' : 'Alege ieșirea audio din setările telefonului.'); } }}><option value="default">{ru ? 'Звук устройства' : 'Sunetul dispozitivului'}</option>{outputs.filter(d => d.deviceId !== 'default').map(d => <option key={d.deviceId} value={d.deviceId}>{d.label || (ru ? 'Аудиовыход' : 'Ieșire audio')}</option>)}</select>}
          <div className="flex items-center gap-16">
            {call.status === 'ringing' && receiving && <Button disabled={busy} size="icon" className="h-16 w-16 rounded-full bg-secondary text-secondary-foreground" {...control(ru ? 'Ответить' : 'Răspunde')} onClick={() => void change('accept')}><Phone className="size-7" /></Button>}
            <Button disabled={locked.current} variant="destructive" size="icon" className="h-16 w-16 rounded-full" {...control(call.status === 'ringing' && receiving ? (ru ? 'Отклонить' : 'Refuză') : (ru ? 'Завершить' : 'Închide apelul'))} onClick={() => void change(call.status === 'ringing' && receiving ? 'decline' : 'end')}><PhoneOff className="size-7" /></Button>
          </div>
        </footer>
      </div>, document.body)}
  </Context.Provider>;
}
