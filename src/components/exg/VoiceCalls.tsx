import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { createPortal } from 'react-dom';
import { Mic, MicOff, Phone, PhoneOff, Volume2 } from 'lucide-react';
import { toast } from 'sonner';
import type { IAgoraRTCClient, IMicrophoneAudioTrack } from 'agora-rtc-sdk-ng';
import { voiceAction, type VoiceCall } from '@/lib/voice.functions';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { StoredAvatar } from './Img';
import outgoing from '@/assets/call-outgoing.mp3.asset.json';
import incoming from '@/assets/call-incoming.mp3.asset.json';

const Context = createContext<{ start: (peer: string) => void; busy: boolean }>({ start: () => {}, busy: false });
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
  const [muted, setMuted] = useState(false);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const client = useRef<IAgoraRTCClient | null>(null);
  const mic = useRef<IMicrophoneAudioTrack | null>(null);
  const ring = useRef<HTMLAudioElement | null>(null);
  const locked = useRef(false);
  const update = (next: VoiceCall | null) => { current.current = next; setCall(next); };
  const errorText = (error: unknown) => {
    const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : '';
    if (/PERMISSION|NOT_ALLOWED/.test(code) || (error instanceof Error && error.name === 'NotAllowedError')) return ru ? 'Разреши доступ к микрофону в настройках телефона.' : 'Permite accesul la microfon în setările telefonului.';
    return error instanceof Error ? error.message : (ru ? 'Не удалось подключить звонок.' : 'Nu s-a putut conecta apelul.');
  };

  useEffect(() => {
    if (!userId) { update(null); return; }
    let stopped = false;
    let polling = false;
    const poll = async () => {
      if (polling || locked.current) return;
      polling = true;
      try {
        const id = current.current?.id;
        const result = await action({ data: { action: 'poll', id } });
        if (stopped || locked.current || current.current?.id !== id) return;
        const next = result.call;
        if (next && !['ringing','accepted'].includes(next.status)) {
          if (next.status === 'declined') toast(ru ? 'Звонок отклонён' : 'Apel refuzat');
          if (next.status === 'missed') toast(ru ? 'Нет ответа' : 'Nu a răspuns');
          update(null);
        } else update(next);
      } catch { /* A transient fetch must never replay a call or create a second one. */ }
      finally { polling = false; }
    };
    void poll();
    const timer = setInterval(() => void poll(), 2500);
    return () => { stopped = true; clearInterval(timer); };
  }, [userId, action, ru]);

  useEffect(() => {
    if (call?.status !== 'ringing') return;
    const audio = new Audio(call.callerId === userId ? outgoing.url : incoming.url);
    audio.loop = true;
    ring.current = audio;
    const play = () => { void audio.play().then(() => setSoundBlocked(false)).catch(() => setSoundBlocked(true)); };
    play();
    window.addEventListener('pointerdown', play);
    return () => { window.removeEventListener('pointerdown', play); audio.pause(); audio.src = ''; ring.current = null; setSoundBlocked(false); };
  }, [call?.id, call?.status, userId]);

  useEffect(() => {
    if (!call || call.status !== 'accepted' || !userId) return;
    const id = call.id;
    let stopped = false;
    let localClient: IAgoraRTCClient | null = null;
    let localMic: IMicrophoneAudioTrack | null = null;
    const timeout = setTimeout(() => {
      if (stopped) return;
      toast.error(ru ? 'Не удалось подключиться к Agora. Проверь интернет и настройки проекта.' : 'Nu s-a putut conecta la Agora. Verifică internetul și setările proiectului.');
      void action({ data: { action: 'end', id } }).catch(() => {});
      update(null);
    }, 30000);
    setMuted(false); setConnected(false);
    const connect = async () => {
      try {
        const [{ default: Agora }, result] = await Promise.all([import('agora-rtc-sdk-ng'), action({ data: { action: 'join', id } })]);
        if (stopped || !result.access) return;
        Agora.setLogLevel(4);
        localClient = Agora.createClient({ mode: 'rtc', codec: 'vp8' });
        client.current = localClient;
        const rtc = localClient;
        rtc.on('user-published', async (remote, media) => { if (media !== 'audio' || stopped) return; try { await rtc.subscribe(remote, media); if (!stopped) { clearTimeout(timeout); remote.audioTrack?.play(); setConnected(true); } } catch { if (!stopped) toast.error(ru ? 'Не удалось воспроизвести звук' : 'Nu s-a putut reda sunetul'); } });
        rtc.on('user-left', () => { if (!stopped) { void action({ data: { action: 'end', id } }).catch(() => {}); update(null); } });
        rtc.on('connection-state-change', state => { if (!stopped && state !== 'CONNECTED') setConnected(false); });
        rtc.on('token-privilege-will-expire', async () => {
          try { const renewed = await action({ data: { action: 'join', id } }); if (!stopped && renewed.access) await rtc.renewToken(renewed.access.token); } catch { if (!stopped) { toast.error(ru ? 'Звонок завершён' : 'Apelul s-a încheiat'); update(null); } }
        });
        await rtc.join(result.access.appId, result.access.channel, result.access.token, result.access.uid);
        if (stopped) { await rtc.leave(); return; }
        localMic = await Agora.createMicrophoneAudioTrack({ encoderConfig: 'speech_standard' });
        if (stopped) { localMic.close(); await rtc.leave(); return; }
        mic.current = localMic;
        await rtc.publish(localMic);
      } catch (error) {
        if (!stopped) { toast.error(errorText(error)); void action({ data: { action: 'end', id } }).catch(() => {}); update(null); }
      }
    };
    void connect();
    return () => { stopped = true; clearTimeout(timeout); localMic?.close(); mic.current = null; localClient?.removeAllListeners(); void localClient?.leave().catch(() => {}); client.current = null; setConnected(false); };
  }, [call?.id, call?.status, userId, action]);

  useEffect(() => {
    if (!connected || !call?.acceptedAt) { setSeconds(0); return; }
    const started = new Date(call.acceptedAt).getTime();
    const tick = () => setSeconds(Math.max(0, Math.floor((Date.now() - started) / 1000)));
    tick(); const timer = setInterval(tick, 1000); return () => clearInterval(timer);
  }, [connected, call?.acceptedAt]);

  async function change(kind: 'accept' | 'decline' | 'end') {
    const id = current.current?.id;
    if (!id || locked.current) return;
    locked.current = true; setBusy(true);
    try {
      if (kind === 'accept') {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach(track => track.stop());
      }
      const result = await action({ data: { action: kind, id } }); update(kind === 'accept' ? result.call : null);
    }
    catch (error) { toast.error(errorText(error)); }
    finally { locked.current = false; setBusy(false); }
  }
  async function start(peer: string) {
    if (locked.current || current.current) return;
    locked.current = true; setBusy(true);
    // Request microphone permission from the initiating tap, before ringing the other person.
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop());
      const result = await action({ data: { action: 'start', peer } }); update(result.call);
    } catch (error) { toast.error(errorText(error)); }
    finally { locked.current = false; setBusy(false); }
  }
  const receiving = call?.callerId !== userId;
  const status = call?.status === 'ringing' ? (receiving ? (ru ? 'Входящий аудиозвонок' : 'Apel audio primit') : (ru ? 'Вызов…' : 'Se apelează…')) : connected ? `${Math.floor(seconds / 60).toString().padStart(2,'0')}:${(seconds % 60).toString().padStart(2,'0')}` : (ru ? 'Подключение…' : 'Se conectează…');
  return <Context.Provider value={{ start: peer => void start(peer), busy: busy || !!call }}>{children}
    {call && createPortal(<div className="fixed inset-0 z-[160] flex items-center justify-center bg-background/95 p-4" role="dialog" aria-modal="true" aria-label={ru ? 'Аудиозвонок' : 'Apel audio'}>
      <div className="flex w-full max-w-[320px] flex-col items-center gap-6 text-center">
        <p className="font-display text-sm text-secondary">EX GAMING</p>
        <StoredAvatar bucket="avatars" path={call.avatar} fallback={(call.nickname ?? 'EX').slice(0,2)} className="h-28 w-28 rounded-full border-2 border-secondary" />
        <h2 className="w-full break-words font-display text-2xl">{call.nickname ?? 'EX'}</h2>
        <p role="status" className="text-muted-foreground">{status}</p>
        {soundBlocked && <Button variant="ghost" onClick={() => { void ring.current?.play().then(() => setSoundBlocked(false)).catch(() => {}); }}><Volume2 />{ru ? 'Включить звонок' : 'Pornește soneria'}</Button>}
        <div className="flex items-center gap-7 pt-6">
          {call.status === 'ringing' && receiving && <Button disabled={busy} size="icon" className="h-16 w-16 rounded-full bg-secondary text-secondary-foreground" aria-label={ru ? 'Ответить' : 'Răspunde'} title={ru ? 'Ответить' : 'Răspunde'} onClick={() => void change('accept')}><Phone className="size-7" /></Button>}
          {call.status === 'accepted' && <Button disabled={!mic.current || busy} variant="outline" size="icon" className="h-14 w-14 rounded-full" aria-label={ru ? 'Микрофон' : 'Microfon'} aria-pressed={muted} title={ru ? 'Микрофон' : 'Microfon'} onClick={() => { const next = !muted; void mic.current?.setMuted(next).then(() => setMuted(next)).catch(error => toast.error(errorText(error))); }}>{muted ? <MicOff /> : <Mic />}</Button>}
          <Button disabled={busy} variant="destructive" size="icon" className="h-16 w-16 rounded-full" aria-label={call.status === 'ringing' && receiving ? (ru ? 'Отклонить' : 'Refuză') : (ru ? 'Завершить' : 'Închide apelul')} title={ru ? 'Завершить' : 'Închide apelul'} onClick={() => void change(call.status === 'ringing' && receiving ? 'decline' : 'end')}><PhoneOff className="size-7" /></Button>
        </div>
      </div>
    </div>, document.body)}
  </Context.Provider>;
}