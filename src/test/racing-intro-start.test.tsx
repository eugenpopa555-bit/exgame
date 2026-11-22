import { act, fireEvent, render, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RaceVideo } from '@/game/diamond-racing/cinematic';

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });
describe('automatic intro handoff', () => {
  it('starts the solo race automatically after the START title, exactly once', () => {
    vi.useFakeTimers();
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    const onDone = vi.fn();
    const { container } = render(<RaceVideo clip="solo" lang="ro" onDone={onDone} />);
    const video = container.querySelector('video');
    if (!video) throw new Error('Missing intro media');
    fireEvent.ended(video);
    expect(onDone).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1799); });
    expect(onDone).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(onDone).toHaveBeenCalledTimes(1);
  });
  it('uses the same automatic title handoff when solo video fails', () => {
    vi.useFakeTimers();
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    const onDone = vi.fn();
    const { container } = render(<RaceVideo clip="solo" lang="ru" onDone={onDone} />);
    const video = container.querySelector('video');
    if (!video) throw new Error('Missing intro media');
    fireEvent.error(video);
    expect(onDone).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1800); });
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});