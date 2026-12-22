import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AiTranslateButton } from '@/components/exai/AiTranslate';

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
  start: vi.fn(),
  stop: vi.fn(),
  setMuted: vi.fn(),
  resumePlayback: vi.fn(),
  toast: vi.fn(),
  event: undefined as undefined | ((event: { type: string; [key: string]: unknown }) => void),
  voice: { status: 'idle', error: null, muted: false, playbackBlocked: false },
}));

vi.mock('@tanstack/react-start', () => ({ useServerFn: () => mocks.prepare }));
vi.mock('@/lib/ex-ai.functions', () => ({ prepareAiTranslate: {} }));
vi.mock('@/lib/translate-room.functions', () => ({ createTranslateRoom: {}, translateRoomStatus: {} }));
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

const startRo = () => fireEvent.click(screen.getByRole('button', { name: 'Începe' }));

describe('EX AI translator button', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.voice = { status: 'idle', error: null, muted: false, playbackBlocked: false };
    mocks.prepare.mockResolvedValue({ token: '00000000-0000-4000-8000-000000000001' });
    mocks.start.mockImplementation(() => { mocks.voice.status = 'connecting'; });
  });

  it('opens the translator from the round button and asks for the translate mode', async () => {
    render(<AiTranslateButton ru={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Traducător EX AI' }));
    // Nothing is listened to until the player has seen the languages and pressed start.
    expect(mocks.prepare).not.toHaveBeenCalled();
    startRo();
    await waitFor(() => expect(mocks.start).toHaveBeenCalledWith('/api/live?ticket=00000000-0000-4000-8000-000000000001&lang=ro&mode=translate&mine=ro&theirs=en'));
    act(() => mocks.event?.({ type: 'app.connected' }));
    act(() => mocks.event?.({ type: 'session.input_transcript.delta', delta: 'Good morning everyone.', start_ms: 1 }));
    act(() => mocks.event?.({ type: 'session.output_transcript.delta', delta: 'Bună dimineața tuturor.', start_ms: 2 }));
    expect(screen.getByText('Bună dimineața tuturor.')).toBeTruthy();
    expect(screen.getByText('Good morning everyone.')).toBeTruthy();
  });

  it('asks for Russian when the player reads the app in Russian', async () => {
    render(<AiTranslateButton ru />);
    fireEvent.click(screen.getByRole('button', { name: 'Переводчик' }));
    fireEvent.click(screen.getByRole('button', { name: 'Начать' }));
    await waitFor(() => expect(mocks.start).toHaveBeenCalledWith(expect.stringContaining('&lang=ru&mode=translate&mine=ru&theirs=en')));
  });

  it('starts with spoken translation even when an old preference disabled it', async () => {
    localStorage.setItem('ex-ai-translate-voice', 'off');
    render(<AiTranslateButton ru={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Traducător EX AI' }));
    expect(screen.queryByRole('button', { name: 'Traducere cu voce' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Schimbă limbile între ele' })).toBeNull();
    expect((screen.getByLabelText('Vocea traducătorului') as HTMLAudioElement).muted).toBe(false);
    startRo();
    await waitFor(() => expect(mocks.start).toHaveBeenCalled());
    expect((screen.getByLabelText('Vocea traducătorului') as HTMLAudioElement).muted).toBe(false);
  });

  it('follows fractional finger movement instead of waiting for a full language step', () => {
    render(<AiTranslateButton ru={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Traducător EX AI' }));
    const mine = screen.getByRole('group', { name: 'Limba mea' });
    const selected = within(mine).getByRole('button', { name: 'Română' });
    const before = selected.style.getPropertyValue('--arc-x');
    fireEvent.pointerDown(mine, { pointerId: 3, button: 0, clientX: 180 });
    fireEvent.pointerMove(mine, { pointerId: 3, clientX: 165 });
    expect(selected.style.getPropertyValue('--arc-x')).not.toBe(before);
    expect(mine.getAttribute('data-dragging')).toBe('true');
    fireEvent.pointerUp(mine, { pointerId: 3, clientX: 165 });
    expect(selected.style.getPropertyValue('--arc-x')).toBe(before);
    expect(mine.getAttribute('data-dragging')).toBe('false');
  });

  it('lets the player pick both languages and remembers them for next time', async () => {
    render(<AiTranslateButton ru={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Traducător EX AI' }));
    const mine = screen.getByRole('group', { name: 'Limba mea' });
    const theirs = screen.getByRole('group', { name: 'Limba lor' });
    fireEvent.click(within(mine).getByRole('button', { name: 'Rusă' }));
    fireEvent.keyDown(within(theirs).getByRole('button', { name: 'Engleză' }), { key: 'ArrowRight' });
    fireEvent.keyDown(within(theirs).getByRole('button', { name: 'Ucraineană' }), { key: 'ArrowRight' });
    fireEvent.click(screen.getByRole('button', { name: 'Începe' }));
    await waitFor(() => expect(mocks.start).toHaveBeenCalledWith(expect.stringContaining('&mine=ru&theirs=nl')));
    expect(JSON.parse(localStorage.getItem('ex-ai-translate-pair') ?? 'null')).toEqual({ mine: 'ru', theirs: 'nl' });
  });

  it('swaps the two sides when the player picks the other side\'s language', () => {
    render(<AiTranslateButton ru={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Traducător EX AI' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Limba mea' })).getByRole('button', { name: 'Engleză' }));
    expect(within(screen.getByRole('group', { name: 'Limba mea' })).getByRole('button', { name: 'Engleză' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('turns both semicircles by dragging and starts with the languages shown in their centres', async () => {
    render(<AiTranslateButton ru={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Traducător EX AI' }));
    const mine = screen.getByRole('group', { name: 'Limba mea' });
    const theirs = screen.getByRole('group', { name: 'Limba lor' });
    fireEvent.pointerDown(mine, { pointerId: 1, button: 0, clientX: 180 });
    fireEvent.pointerMove(mine, { pointerId: 1, clientX: 132 });
    fireEvent.pointerUp(mine, { pointerId: 1, clientX: 132 });
    expect(within(mine).getByRole('button', { name: 'Rusă' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.pointerDown(theirs, { pointerId: 2, button: 0, clientX: 180 });
    fireEvent.pointerMove(theirs, { pointerId: 2, clientX: 84 });
    fireEvent.pointerUp(theirs, { pointerId: 2, clientX: 84 });
    expect(within(theirs).getByRole('button', { name: 'Olandeză' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Începe' }));
    await waitFor(() => expect(mocks.start).toHaveBeenCalledWith(expect.stringContaining('&mine=ru&theirs=nl')));
  });

  it('cycles all languages on tap and wraps the semicircle without dropping a language', () => {
    render(<AiTranslateButton ru={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Traducător EX AI' }));
    const mine = screen.getByRole('group', { name: 'Limba mea' });
    const labels = ['Română', 'Rusă', 'Engleză', 'Ucraineană', 'Olandeză', 'Germană', 'Franceză', 'Italiană', 'Spaniolă', 'Portugheză', 'Poloneză', 'Turcă'];
    for (const label of labels) {
      const selected = within(mine).getByRole('button', { name: label });
      expect(selected.getAttribute('aria-pressed')).toBe('true');
      fireEvent.click(selected);
    }
    expect(within(mine).getByRole('button', { name: 'Română' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('stops listening from the stop control', async () => {
    render(<AiTranslateButton ru={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Traducător EX AI' }));
    startRo();
    await waitFor(() => expect(mocks.start).toHaveBeenCalled());
    act(() => mocks.event?.({ type: 'app.connected' }));
    fireEvent.click(screen.getByRole('button', { name: 'Încheie traducerea' }));
    expect(mocks.stop).toHaveBeenCalledOnce();
  });

  it('refuses to open when the daily translator allowance is used up', async () => {
    mocks.prepare.mockResolvedValue({ error: 'limit' });
    render(<AiTranslateButton ru={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Traducător EX AI' }));
    startRo();
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith('Ai folosit toate traducătorile de azi. Revine mâine.'));
    expect(mocks.start).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: 'Traducător EX AI' })).toBeNull();
  });
});
