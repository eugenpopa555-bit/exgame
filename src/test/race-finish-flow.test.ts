import { describe, expect, it, vi } from 'vitest';
import { createRaceFinishConfirmation } from '@/lib/race-finish-flow';

describe('finish photo confirmation ordering', () => {
  it('starts confirmation on the first won HUD, before capture can await it', async () => {
    const confirm = vi.fn(async () => ({ data: 'ok' }));
    const onPhase = createRaceFinishConfirmation(confirm);
    expect(onPhase('running')).toBeNull();
    const request = onPhase('won');
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(request).not.toBeNull();
    expect(await request).toEqual({ data: 'ok' });
    expect(onPhase('won')).toBe(request);
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it('waits for confirmation instead of dropping the photo while the finish is in flight', async () => {
    let finish: ((value: string) => void) | undefined;
    const onPhase = createRaceFinishConfirmation(() => new Promise<string>(resolve => { finish = resolve; }));
    const upload = vi.fn();
    const capture = onPhase('won')?.then(upload);
    expect(upload).not.toHaveBeenCalled();
    finish?.('ok');
    await capture;
    expect(upload).toHaveBeenCalledWith('ok');
  });
});