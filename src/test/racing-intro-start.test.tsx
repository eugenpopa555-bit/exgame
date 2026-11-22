import { fireEvent, render, screen, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RaceVideo } from '@/game/diamond-racing/cinematic';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
describe('manual intro handoff', () => {
  it('does not start the solo race on video completion, only on explicit START', () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    const onDone = vi.fn();
    const { container } = render(<RaceVideo clip="solo" lang="ro" onDone={onDone} />);
    const video = container.querySelector('video');
    if (!video) throw new Error('Missing intro media');
    fireEvent.ended(video);
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'START' }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
  it('keeps a failed solo video from starting the timer automatically', () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    const onDone = vi.fn();
    const { container } = render(<RaceVideo clip="solo" lang="ru" onDone={onDone} />);
    const video = container.querySelector('video');
    if (!video) throw new Error('Missing intro media');
    fireEvent.error(video);
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'START' }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});