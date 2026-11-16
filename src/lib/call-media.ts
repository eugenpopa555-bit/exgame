/** Connected means local publication AND subscribed remote audio, never just signaling acceptance. */
export function callBelongsToConversation(call: { caller_id: string; recipient_id: string }, userId: string | null, peerId: string) {
  return !!userId && ((call.caller_id === userId && call.recipient_id === peerId) || (call.caller_id === peerId && call.recipient_id === userId));
}

export function callMediaReady(localPublished: boolean, remoteSubscribed: boolean, transport: string) {
  return localPublished && remoteSubscribed && transport === 'CONNECTED';
}
export function callDuration(connectedAt: string | null, now: number) {
  return connectedAt ? Math.max(0, Math.floor((now - Date.parse(connectedAt)) / 1000)) : 0;
}
export async function setCallNoise(track: MediaStreamTrack, enabled: boolean) {
  if (!('noiseSuppression' in track.getSettings())) throw new Error('Noise suppression unavailable');
  await track.applyConstraints({ noiseSuppression: { exact: enabled } });
  if (track.getSettings().noiseSuppression !== enabled) throw new Error('Noise suppression unavailable');
}
