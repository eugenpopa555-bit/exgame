import { useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { AudioLines, Mic, MicOff, PhoneOff, Play, RotateCcw, X } from 'lucide-react';
import { toast } from 'sonner';
import { useLiveVoice, type LiveEvent } from '@/hooks/use-live-voice';
import { prepareAiVoice } from '@/lib/ex-ai.functions';
import { AI_ERRORS } from '@/lib/ex-ai';
import face from '@/assets/ex-ai-logo.webp.asset.json';

type Fragment = { id: string; role: 'user' | 'assistant'; text: string; start: number; order: number };

function errorText(message: string, ru: boolean) {
  if (/permission|notallowed|microphone|denied/i.test(message)) return ru
    ? 'Разреши доступ к микрофону в настройках браузера и попробуй снова.'
    : 'Permite accesul la microfon în setările browserului și încearcă din nou.';
  if (/credit|payment/i.test(message)) return AI_ERRORS.credits[ru ? 1 : 0];
  return ru ? 'Conversația vocală nu a putut continua. Poți porni una nouă.' : 'Conversația vocală nu a putut continua. Poți porni una nouă.';
}

function timeLabel(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Real-time EX AI conversation: male voice, captions, interruption, mute and immediate microphone teardown. */
export function AiVoiceButton({ ru }: { ru: boolean }) {
  const prepare = useServerFn(prepareAiVoice);
  const attempt = useRef(0);
  const [open, setOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [fragments, setFragments] = useState<Fragment[]>([]);
  const voice = useLiveVoice({
    onEvent(event: LiveEvent) {
      if (event.type === 'gateway.session.created') setSeconds(15);
      if (event.type === 'session.usage.updated' || event.type === 'session.closed') {
        const value = event.usage?.seconds;
        if (typeof value === 'number' && Number.isFinite(value)) setSeconds(Math.max(15, Math.floor(value)));
      }
      if (event.type === 'app.delegation.pending') setThinking(true);
      if (event.type === 'app.closed') setThinking(false);
      if (event.type !== 'session.input_transcript.delta' && event.type !== 'session.output_transcript.delta') return;
      const delta = typeof event['delta'] === 'string' ? event['delta'] : '';
      if (!delta) return;
      const role: Fragment['role'] = event.type === 'session.input_transcript.delta' ? 'user' : 'assistant';
      const start = typeof event['start_ms'] === 'number' ? event['start_ms'] : 0;
      setThinking(false);
      setFragments((old) => [...old, { id: crypto.randomUUID(), role, text: delta, start, order: Date.now() + Math.random() }].slice(-400));
    },
  });

  const captions = useMemo(() => {
    const rows: { id: string; role: 'user' | 'assistant'; text: string }[] = [];
    for (const part of [...fragments].sort((a, b) => a.start - b.start || a.order - b.order)) {
      const last = rows.at(-1);
      if (last?.role === part.role) last.text += part.text;
      else rows.push({ id: part.id, role: part.role, text: part.text });
    }
    return rows;
  }, [fragments]);

  const canStart = voice.status === 'idle' || voice.status === 'closed';
  const begin = async () => {
    if (preparing || !canStart) return;
    const current = ++attempt.current;
    setPreparing(true); setOpen(true); setThinking(false); setSeconds(0); setFragments([]);
    try {
      const reply = await prepare();
      if (current !== attempt.current) return;
      if ('error' in reply) {
        toast.error(reply.error === 'credits' ? AI_ERRORS.credits[ru ? 1 : 0] : AI_ERRORS.failed[ru ? 1 : 0]);
        setOpen(false);
        return;
      }
      voice.start(`/api/live?ticket=${encodeURIComponent(reply.token)}&lang=${ru ? 'ru' : 'ro'}`);
    } catch {
      if (current !== attempt.current) return;
      toast.error(AI_ERRORS.failed[ru ? 1 : 0]);
      setOpen(false);
    } finally {
      if (current === attempt.current) setPreparing(false);
    }
  };
  const close = () => { attempt.current++; voice.stop(); setPreparing(false); setOpen(false); };
  const status = preparing ? (ru ? 'Подготавливаю разговор…' : 'Pregătesc conversația…')
    : voice.status === 'connecting' ? (ru ? 'Подключаюсь…' : 'Se conectează…')
      : voice.status === 'stopping' ? (ru ? 'Останавливаю…' : 'Se oprește…')
        : voice.status === 'closed' ? (ru ? 'Conversația s-a încheiat' : 'Conversația s-a încheiat')
          : thinking ? (ru ? 'EX AI se gândește…' : 'EX AI se gândește…')
            : (ru ? 'Vorbește natural — te ascult' : 'Vorbește natural — te ascult');

  return <>
    <button type="button" className="exai-round exai-voice-launcher" aria-label={ru ? 'Vorbește cu EX AI' : 'Vorbește cu EX AI'} onClick={() => void begin()} disabled={preparing || !canStart}><svg className="exai-voice-symbol" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M7 13v6M13 5v22M19 9v14M25 13v6" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" /></svg></button>
    <audio ref={voice.audioRef} controls className="exai-voice-audio" aria-label={ru ? 'Vocea EX AI' : 'Vocea EX AI'} />
    {open && <div className="exai-voice" role="dialog" aria-modal="true" aria-label={ru ? 'Conversație vocală EX AI' : 'Conversație vocală EX AI'}>
      <header className="exai-voice-top"><strong>EX AI</strong><button type="button" className="exai-round" aria-label={ru ? 'Închide conversația vocală' : 'Închide conversația vocală'} onClick={close}><X /></button></header>
      <div className="exai-voice-stage">
        <div className="exai-voice-orb" data-active={voice.status === 'connected'}><span /><span /><img src={face.url} alt="EX AI" width={720} height={252} /></div>
        <h2>{status}</h2>
        <p>{ru ? 'Спокойный мужской голос. Меня можно перебить в любой момент.' : 'Voce masculină, calmă. Mă poți întrerupe oricând.'}</p>
        {seconds > 0 && <small className="exai-voice-time"><AudioLines />{timeLabel(seconds)}</small>}
      </div>
      {(captions.length > 0 || voice.error) && <div className="exai-voice-captions" aria-live="polite">
        {captions.slice(-8).map((row) => <p key={row.id} data-role={row.role}><strong>{row.role === 'user' ? (ru ? 'Tu' : 'Tu') : 'EX AI'}</strong><span>{row.text}</span></p>)}
        {voice.error && <p role="alert" className="exai-voice-error">{errorText(voice.error, ru)}</p>}
      </div>}
      {voice.playbackBlocked && <button type="button" className="exai-voice-resume" onClick={voice.resumePlayback}><Play />{ru ? 'Redă vocea' : 'Redă vocea'}</button>}
      <div className="exai-voice-controls">
        {canStart ? <button type="button" className="exai-voice-retry" onClick={() => void begin()} disabled={preparing}><RotateCcw />{ru ? 'Pornește din nou' : 'Pornește din nou'}</button> : <>
          <button type="button" className="exai-round" aria-label={voice.muted ? (ru ? 'Pornește microfonul' : 'Pornește microfonul') : (ru ? 'Oprește microfonul temporar' : 'Oprește microfonul temporar')} aria-pressed={voice.muted} disabled={voice.status !== 'connected'} onClick={() => voice.setMuted(!voice.muted)}>{voice.muted ? <MicOff /> : <Mic />}</button>
          <button type="button" className="exai-voice-stop" aria-label={ru ? 'Încheie conversația' : 'Încheie conversația'} disabled={voice.status === 'stopping'} onClick={voice.stop}><PhoneOff /></button>
          <span className="exai-voice-spacer" />
        </>}
      </div>
    </div>}
  </>;
}
