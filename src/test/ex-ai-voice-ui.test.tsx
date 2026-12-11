import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AiVoiceButton } from '@/components/exai/AiVoice';
import { useVoiceLive } from '@/lib/ex-ai-voice-bridge';

function LiveProbe() {
  const live = useVoiceLive();
  return <output data-testid="live">{live ? live.turns.map((turn) => `${turn.role}:${turn.text}`).join('|') : 'none'}</output>;
}

class TestPointerEvent extends MouseEvent {
  pointerId: number;
  isPrimary: boolean;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 0;
    this.isPrimary = init.isPrimary ?? true;
  }
}
vi.stubGlobal('PointerEvent', TestPointerEvent);
HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;

const mocks = vi.hoisted(() => ({
  prepare: vi.fn(),
  save: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  setMuted: vi.fn(),
  resumePlayback: vi.fn(),
  toast: vi.fn(),
  savePicture: vi.fn(),
  event: undefined as undefined | ((event: { type: string; [key: string]: unknown }) => void),
  voice: { status: 'idle', error: null, muted: false, playbackBlocked: false },
}));

vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: { kind?: string }) => (fn.kind === 'save' ? mocks.save : mocks.prepare) }));
vi.mock('@/lib/ex-ai.functions', () => ({ prepareAiVoice: { kind: 'prepare' }, saveAiVoiceTurns: { kind: 'save' } }));
vi.mock('@/lib/ex-ai-save', () => ({ saveAiPicture: mocks.savePicture }));
vi.mock('sonner', () => ({ toast: { error: mocks.toast } }));
vi.mock('@/hooks/use-live-voice', () => ({
  useLiveVoice: (options: { onEvent: (event: { type: string; [key: string]: unknown }) => void }) => {
    mocks.event = (event) => {
      if (event.type === 'app.connected') mocks.voice.status = 'connected';
      options.onEvent(event);
    };
    return { ...mocks.voice, audioRef: { current: null }, streams: () => ({ microphone: undefined, playback: undefined }), start: mocks.start, stop: mocks.stop, setMuted: mocks.setMuted, resumePlayback: mocks.resumePlayback };
  },
}));

describe('EX AI voice panel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.voice = { status: 'idle', error: null, muted: false, playbackBlocked: false };
    mocks.prepare.mockResolvedValue({ token: '00000000-0000-4000-8000-000000000001' });
    mocks.start.mockImplementation(() => { mocks.voice.status = 'connecting'; });
    mocks.save.mockImplementation(async ({ data }: { data: { threadId: string | null; turns: { role: 'user' | 'assistant'; text: string }[] } }) => ({ threadId: data.threadId ?? 'thread-new', messages: data.turns.map((turn, index) => ({ id: `m-${turn.text}-${index}`, role: turn.role, body: turn.text, created_at: '2026-12-11T18:00:00Z' })) }));
  });

  it('starts only from the microphone, shows both speakers and controls mute and Stop', async () => {
    render(<AiVoiceButton ru={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vorbește cu EX AI' }));
    await waitFor(() => expect(mocks.start).toHaveBeenCalledWith('/api/live?ticket=00000000-0000-4000-8000-000000000001&lang=ro'));
    act(() => mocks.event?.({ type: 'app.connected' }));
    act(() => mocks.event?.({ type: 'session.input_transcript.delta', delta: 'Cum ', start_ms: 1 }));
    act(() => mocks.event?.({ type: 'session.input_transcript.delta', delta: 'joc?', start_ms: 2 }));
    act(() => mocks.event?.({ type: 'session.output_transcript.delta', delta: 'Apasă Start.', start_ms: 3 }));
    expect(screen.getByText('Apasă Start.')).toBeTruthy();
    expect(screen.queryByText('Cum joc?')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Atinge ecranul — conversația' }));
    expect(screen.getByText('Cum joc?')).toBeTruthy();
    expect(screen.getByText('Apasă Start.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Atinge ecranul — efectele' }));
    expect(screen.queryByText('Cum joc?')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Oprește microfonul temporar' }));
    expect(mocks.setMuted).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByRole('button', { name: 'Încheie conversația' }));
    expect(mocks.stop).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Conversație vocală EX AI' })).toBeNull());
  });

  it('made small, the call keeps running behind the floating button, shows live words to the chat and reopens on tap', async () => {
    render(<><AiVoiceButton ru={false} launcher={false} threadId="11111111-1111-4111-8111-111111111111" /><LiveProbe /></>);
    expect(screen.queryByRole('button', { name: 'Vorbește cu EX AI' })).toBeNull();
    render(<AiVoiceButton ru={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vorbește cu EX AI' }));
    await waitFor(() => expect(mocks.start).toHaveBeenCalled());
    act(() => mocks.event?.({ type: 'app.connected' }));
    act(() => mocks.event?.({ type: 'session.input_transcript.delta', delta: 'Ce premii sunt?', start_ms: 1 }));
    act(() => mocks.event?.({ type: 'session.output_transcript.delta', delta: 'La EX RUNNER ', start_ms: 2 }));
    fireEvent.click(screen.getByRole('button', { name: 'Micșorează și continuă în aplicație' }));
    expect(screen.queryByRole('dialog', { name: 'Conversație vocală EX AI' })).toBeNull();
    expect(mocks.stop).not.toHaveBeenCalled();
    act(() => mocks.event?.({ type: 'session.output_transcript.delta', delta: '110 diamante.', start_ms: 3 }));
    // The finished question is stored as a normal message; the answer still being spoken stays live for the chat.
    await waitFor(() => expect(screen.getByTestId('live').textContent).toBe('assistant:La EX RUNNER 110 diamante.'));
    expect(mocks.save).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Deschide conversația vocală' }));
    expect(screen.getByRole('dialog', { name: 'Conversație vocală EX AI' })).toBeTruthy();
    expect(mocks.stop).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Încheie conversația' }));
    expect(mocks.stop).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.getByTestId('live').textContent).toBe('none'));
  });

  it('leaves the voice page from the red exit button exactly like Stop', async () => {
    render(<AiVoiceButton ru={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vorbește cu EX AI' }));
    await waitFor(() => expect(mocks.start).toHaveBeenCalled());
    act(() => mocks.event?.({ type: 'app.connected' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ieși din conversația vocală' }));
    expect(mocks.stop).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Conversație vocală EX AI' })).toBeNull());
  });

  it('does not open a hidden paid call when the panel closes during ticket preparation', async () => {
    let issue: (value: { token: string }) => void = () => {};
    mocks.prepare.mockReturnValue(new Promise((resolve) => { issue = resolve; }));
    render(<AiVoiceButton ru={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vorbește cu EX AI' }));
    await screen.findByRole('dialog', { name: 'Conversație vocală EX AI' });
    fireEvent.click(screen.getByRole('button', { name: 'Încheie conversația' }));
    await act(async () => {
      issue({ token: '00000000-0000-4000-8000-000000000001' });
      await Promise.resolve();
    });
    expect(mocks.start).not.toHaveBeenCalled();
    expect(mocks.stop).toHaveBeenCalledOnce();
  });

  it('keeps voice closed and starts no connection during the owner credit pause', async () => {
    mocks.prepare.mockResolvedValue({ error: 'credits' });
    render(<AiVoiceButton ru={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vorbește cu EX AI' }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledOnce());
    expect(mocks.start).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: 'Conversație vocală EX AI' })).toBeNull();
  });

  it('moves by dragging without starting a call and remembers the chosen position', async () => {
    const first = render(<AiVoiceButton ru={false} />);
    const button = screen.getByRole('button', { name: 'Vorbește cu EX AI' });
    const initialX = Number.parseFloat(button.style.left);
    const initialY = Number.parseFloat(button.style.top);
    const startX = initialX + 23;
    const startY = initialY + 23;
    fireEvent.pointerDown(button, { pointerId: 7, isPrimary: true, button: 0, clientX: startX, clientY: startY });
    fireEvent.pointerMove(button, { pointerId: 7, isPrimary: true, clientX: startX - 180, clientY: startY + 120 });
    fireEvent.pointerUp(button, { pointerId: 7, isPrimary: true, button: 0, clientX: startX - 180, clientY: startY + 120 });
    fireEvent.click(button);
    expect(mocks.prepare).not.toHaveBeenCalled();
    expect(button.style.left).toBe(`${initialX - 180}px`);
    expect(button.style.top).toBe(`${initialY + 120}px`);
    first.unmount();
    render(<AiVoiceButton ru={false} />);
    await waitFor(() => {
      const restored = screen.getByRole('button', { name: 'Vorbește cu EX AI' });
      expect(restored.style.left).toBe(`${initialX - 180}px`);
      expect(restored.style.top).toBe(`${initialY + 120}px`);
    });
  });

  it('saves every spoken turn into the chat: finished turns at once, the last one on Exit, never twice', async () => {
    const saved = vi.fn();
    render(<AiVoiceButton ru={false} threadId="thread-open" onSaved={saved} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vorbește cu EX AI' }));
    await waitFor(() => expect(mocks.start).toHaveBeenCalled());
    act(() => mocks.event?.({ type: 'app.connected' }));
    act(() => mocks.event?.({ type: 'session.input_transcript.delta', delta: 'Cum joc?', start_ms: 1 }));
    expect(mocks.save).not.toHaveBeenCalled();
    act(() => mocks.event?.({ type: 'session.output_transcript.delta', delta: 'Apasă Start.', start_ms: 2 }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));
    expect(mocks.save.mock.calls[0]?.[0]).toEqual({ data: { threadId: 'thread-open', ru: false, turns: [{ role: 'user', text: 'Cum joc?' }] } });
    fireEvent.click(screen.getByRole('button', { name: 'Ieși din conversația vocală' }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(2));
    expect(mocks.save.mock.calls[1]?.[0]).toEqual({ data: { threadId: 'thread-open', ru: false, turns: [{ role: 'assistant', text: 'Apasă Start.' }] } });
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(2));
    expect(saved.mock.calls.map((call) => call[1][0].body)).toEqual(['Cum joc?', 'Apasă Start.']);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Conversație vocală EX AI' })).toBeNull());
    expect(mocks.save).toHaveBeenCalledTimes(2);
  });

  it('keeps later turns in the conversation the first save created', async () => {
    render(<AiVoiceButton ru={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vorbește cu EX AI' }));
    await waitFor(() => expect(mocks.start).toHaveBeenCalled());
    act(() => mocks.event?.({ type: 'app.connected' }));
    act(() => mocks.event?.({ type: 'session.input_transcript.delta', delta: 'Salut', start_ms: 1 }));
    act(() => mocks.event?.({ type: 'session.output_transcript.delta', delta: 'Salut!', start_ms: 2 }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));
    expect(mocks.save.mock.calls[0]?.[0].data.threadId).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Încheie conversația' }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(2));
    expect(mocks.save.mock.calls[1]?.[0].data.threadId).toBe('thread-new');
  });
  it('makes a picture during the call: the text gives way to the web window, the picture saves on tap and the call keeps running', async () => {
    const saved = vi.fn();
    render(<AiVoiceButton ru={false} threadId="00000000-0000-4000-8000-0000000000aa" onSaved={saved} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vorbește cu EX AI' }));
    await waitFor(() => expect(mocks.start).toHaveBeenCalledWith('/api/live?ticket=00000000-0000-4000-8000-000000000001&lang=ro&thread=00000000-0000-4000-8000-0000000000aa'));
    act(() => mocks.event?.({ type: 'app.connected' }));
    act(() => mocks.event?.({ type: 'session.output_transcript.delta', delta: 'Îți fac acum poza.', start_ms: 1 }));
    expect(screen.getByText('Îți fac acum poza.')).toBeTruthy();

    act(() => mocks.event?.({ type: 'app.image.pending', shape: 'tall' }));
    expect(screen.queryByText('Îți fac acum poza.')).toBeNull();
    expect(screen.queryByText('Vorbește natural — te ascult')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('EX AI creează poza…');

    const attachment = { kind: 'image', path: 'player/gen-1.jpg', name: 'ex-ai.jpg', mime: 'image/jpeg', generated: true };
    act(() => mocks.event?.({ type: 'app.image.ready', shape: 'tall', url: 'https://files.example/pic.jpg', threadId: '00000000-0000-4000-8000-0000000000aa', message: { id: 'img-1', role: 'assistant', body: 'Dragonul tău', created_at: '2026-12-11T20:00:00Z', attachments: [attachment] } }));
    expect(saved).toHaveBeenCalledWith('00000000-0000-4000-8000-0000000000aa', [{ id: 'img-1', role: 'assistant', body: 'Dragonul tău', created_at: '2026-12-11T20:00:00Z', attachments: [attachment] }]);
    fireEvent.click(screen.getByRole('button', { name: 'Descarcă poza' }));
    expect(mocks.savePicture).toHaveBeenCalledWith('https://files.example/pic.jpg');
    expect(mocks.stop).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Descarcă poza' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Închide poza' }));
    expect(screen.queryByRole('button', { name: 'Descarcă poza' })).toBeNull();
    expect(screen.getByText('Îți fac acum poza.')).toBeTruthy();
    expect(mocks.stop).not.toHaveBeenCalled();
  });
  it('shows photographs and an internet answer asked for by voice in the web window while the call keeps running', async () => {
    const onSaved = vi.fn();
    render(<AiVoiceButton ru={false} onSaved={onSaved} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vorbește cu EX AI' }));
    await waitFor(() => expect(mocks.start).toHaveBeenCalled());
    act(() => mocks.event?.({ type: 'app.connected' }));
    act(() => mocks.event?.({ type: 'app.search.pending', kind: 'photos' }));
    expect(screen.getByText('EX AI caută pe internet…')).toBeTruthy();
    const photo = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/BMW_M5.jpg/960px-BMW_M5.jpg';
    const message = { id: 'm-search', body: '🔎 BMW M5', created_at: '2026-12-11T21:00:00Z' };
    act(() => mocks.event?.({ type: 'app.search.ready', kind: 'photos', title: 'BMW M5', photos: [{ url: photo, title: 'BMW M5', page: '' }, { url: 'https://evil.example/x.jpg', title: 'nu' }], threadId: '00000000-0000-4000-8000-0000000000aa', message }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvează poza 1: BMW M5' }));
    expect(mocks.savePicture).toHaveBeenCalledWith(photo);
    expect(screen.queryByRole('button', { name: /Salvează poza 2/ })).toBeNull();
    expect(onSaved).toHaveBeenCalledWith('00000000-0000-4000-8000-0000000000aa', [expect.objectContaining({ id: 'm-search', role: 'assistant' })]);
    act(() => mocks.event?.({ type: 'app.search.ready', kind: 'info', info: { title: 'Sensibilitate Free Fire', points: ['General 95'], sources: [{ title: 'Garena', url: 'https://ff.garena.com' }] }, threadId: null, message: null }));
    expect(screen.getByText('General 95')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Garena' }).getAttribute('href')).toBe('https://ff.garena.com');
    fireEvent.click(screen.getByRole('button', { name: 'Închide rezultatele' }));
    expect(screen.queryByText('General 95')).toBeNull();
    expect(mocks.stop).not.toHaveBeenCalled();
  });

  it('shows a YouTube video asked for by voice in the web window while the call keeps running', async () => {
    const saved = vi.fn();
    render(<AiVoiceButton ru={false} threadId="00000000-0000-4000-8000-0000000000aa" onSaved={saved} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vorbește cu EX AI' }));
    await waitFor(() => expect(mocks.start).toHaveBeenCalled());
    act(() => mocks.event?.({ type: 'app.connected' }));
    act(() => mocks.event?.({ type: 'app.video.pending' }));
    expect(screen.getByRole('status').textContent).toBe('EX AI caută pe YouTube…');
    expect(document.querySelector('.exai-voice-orb')?.getAttribute('data-bare')).toBe('true');
    expect(screen.queryByText('Vorbește natural — te ascult')).toBeNull();

    act(() => mocks.event?.({ type: 'app.video.ready', videoId: 'not a video', title: 'x', threadId: null, message: null }));
    expect(screen.queryByTitle('x')).toBeNull();

    const message = { id: 'vid-1', role: 'assistant', body: '[Avatar trailer](https://www.youtube.com/watch?v=dQw4w9WgXcQ)', created_at: '2026-12-11T20:30:00Z' };
    act(() => mocks.event?.({ type: 'app.video.ready', videoId: 'dQw4w9WgXcQ', title: 'Avatar trailer', threadId: '00000000-0000-4000-8000-0000000000aa', message }));
    expect(screen.getByTitle('Avatar trailer').getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?playsinline=1&rel=0');
    expect(saved).toHaveBeenCalledWith('00000000-0000-4000-8000-0000000000aa', [message]);
    expect(mocks.stop).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Închide videoclipul' }));
    expect(screen.queryByTitle('Avatar trailer')).toBeNull();
    expect(mocks.stop).not.toHaveBeenCalled();
  });
});
