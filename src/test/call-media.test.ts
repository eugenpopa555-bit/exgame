import { expect, it, vi } from 'vitest';
import { callMediaReady, callDuration, setCallNoise, callBelongsToConversation } from '@/lib/call-media';

it('call entries appear only in the exact two-person conversation', () => {
  const c = { caller_id: 'a', recipient_id: 'b' };
  expect(callBelongsToConversation(c, 'a', 'b')).toBe(true);
  expect(callBelongsToConversation(c, 'b', 'a')).toBe(true);
  expect(callBelongsToConversation(c, 'a', 'c')).toBe(false);
  expect(callBelongsToConversation(c, 'c', 'a')).toBe(false);
  expect(callBelongsToConversation(c, null, 'b')).toBe(false);
});

it('requires both participants media and the Agora transport before Connected', () => {
  expect(callMediaReady(true, false, 'CONNECTED')).toBe(false);
  expect(callMediaReady(false, true, 'CONNECTED')).toBe(false);
  expect(callMediaReady(true, true, 'RECONNECTING')).toBe(false);
  expect(callMediaReady(true, true, 'CONNECTED')).toBe(true);
});
it('duration starts at real connection, never at acceptance', () => {
  expect(callDuration(null, 90000)).toBe(0);
  expect(callDuration('1970-01-01T00:01:00Z', 63000)).toBe(3);
});
it('noise switch applies and verifies the actual microphone constraint', async () => {
  let enabled = true;
  const track = { getSettings: () => ({ noiseSuppression: enabled }), applyConstraints: vi.fn(async (c: MediaTrackConstraints) => { enabled = (c.noiseSuppression as ConstrainBooleanParameters).exact ?? enabled; }) } as unknown as MediaStreamTrack;
  await setCallNoise(track, false);
  expect(track.getSettings().noiseSuppression).toBe(false);
  expect(track.applyConstraints).toHaveBeenCalledWith({ noiseSuppression: { exact: false } });
});
it('does not pretend to toggle unsupported noise suppression', async () => {
  const applyConstraints = vi.fn();
  await expect(setCallNoise({ getSettings: () => ({}), applyConstraints } as unknown as MediaStreamTrack, true)).rejects.toThrow('unavailable');
  expect(applyConstraints).not.toHaveBeenCalled();
});