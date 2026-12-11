import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AiVoiceButton } from '@/components/exai/AiVoice';

const mocks = vi.hoisted(() => ({
  prepare: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  setMuted: vi.fn(),
  resumePlayback: vi.fn(),
  toast: vi.fn(),
  event: undefined as undefined | ((event: { type: string; [key: string]: unknown }) => void),
  voice: { status: 'idle', error: null, muted: false, playbackBlocked: false },
}));

vi.mock('@tanstack/react-start', () => ({ useServerFn: () => mocks.prepare }));
vi.mock('@/lib/ex-ai.functions', () => ({ prepareAiVoice: vi.fn() }));
vi.mock('sonner', () => ({ toast: { error: mocks.toast } }));
vi.mock('@/hooks/use-live-voice', () => ({
  useLiveVoice: (options: { onEvent: (event: { type: string; [key: string]: unknown }) => void }) => {
    mocks.event = (event) => {
      if (event.type === 'app.connected') mocks.voice.status = 'connected';
      options.onEvent(event);
    };
    return { ...mocks.voice, audioRef: { current: null }, start: mocks.start, stop: mocks.stop, setMuted: mocks.setMuted, resumePlayback: mocks.resumePlayback };
  },
}));

describe('EX AI voice panel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.voice = { status: 'idle', error: null, muted: false, playbackBlocked: false };
    mocks.prepare.mockResolvedValue({ token: '00000000-0000-4000-8000-000000000001' });
    mocks.start.mockImplementation(() => { mocks.voice.status = 'connecting'; });
  });

  it('starts only from the microphone, shows both speakers and controls mute and Stop', async () => {
    render(<AiVoiceButton ru={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vorbește cu EX AI' }));
    await waitFor(() => expect(mocks.start).toHaveBeenCalledWith('/api/live?ticket=00000000-0000-4000-8000-000000000001&lang=ro'));
    act(() => mocks.event?.({ type: 'app.connected' }));
    act(() => mocks.event?.({ type: 'session.input_transcript.delta', delta: 'Cum ', start_ms: 1 }));
    act(() => mocks.event?.({ type: 'session.input_transcript.delta', delta: 'joc?', start_ms: 2 }));
    act(() => mocks.event?.({ type: 'session.output_transcript.delta', delta: 'Apasă Start.', start_ms: 3 }));
    expect(screen.getByText('Cum joc?')).toBeTruthy();
    expect(screen.getByText('Apasă Start.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Oprește microfonul temporar' }));
    expect(mocks.setMuted).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByRole('button', { name: 'Încheie conversația' }));
    expect(mocks.stop).toHaveBeenCalledOnce();
  });

  it('does not open a hidden paid call when the panel closes during ticket preparation', async () => {
    let issue: (value: { token: string }) => void = () => {};
    mocks.prepare.mockReturnValue(new Promise((resolve) => { issue = resolve; }));
    render(<AiVoiceButton ru={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vorbește cu EX AI' }));
    await screen.findByRole('dialog', { name: 'Conversație vocală EX AI' });
    fireEvent.click(screen.getByRole('button', { name: 'Închide conversația vocală' }));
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
});
