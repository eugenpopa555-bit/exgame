import { act, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { detectTool } from '@/lib/exai-tool-intent';
const live = vi.hoisted(() => ({ event: null as null | ((event: Record<string, unknown>) => void) }));
vi.mock('@/hooks/use-live-voice', () => ({ useLiveVoice: (options: { onEvent: (event: Record<string, unknown>) => void }) => { live.event = options.onEvent; return { status: 'idle', stop: vi.fn(), start: vi.fn(), audioRef: { current: null }, muted: false }; } }));
vi.mock('@/components/exai/NeuralVoiceDock', () => ({ createNeuralLevels: () => ({}), NeuralVoiceDock: () => null }));
import { GuestVoice } from '@/components/exai/GuestAi';
describe('spoken local intent', () => {
  it('uses accumulated user captions, ignores assistant captions and does not restart the call', async () => {
    const onTranscript = vi.fn();
    await act(async () => { render(<GuestVoice ui="en" T={(_ro, _ru, en) => en} prepare={async () => ({ error: 'credits' })} onClose={vi.fn()} onTranscript={onTranscript} />); });
    act(() => { live.event?.({ type: 'session.input_transcript.delta', delta: 'Football ' }); live.event?.({ type: 'session.input_transcript.delta', delta: 'teams' }); });
    expect(onTranscript).toHaveBeenLastCalledWith('Football teams');
    expect(detectTool(onTranscript.mock.calls.at(-1)?.[0] as string)).toBe('sport');
    act(() => { live.event?.({ type: 'session.output_transcript.delta', delta: 'Music' }); });
    expect(onTranscript).toHaveBeenCalledTimes(2);
  });
});
