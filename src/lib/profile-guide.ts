export type ProfileGuideStep = 'avatar' | 'banner' | 'done';
export function profileGuideKey(userId: string): string {
  return `ex-profile-spotlight-v2:${userId}`;
}
export function readProfileGuideStep(saved: string | null): ProfileGuideStep {
  return saved === 'banner' || saved === 'done' ? saved : 'avatar';
}
export function confirmProfileGuideChoice(step: ProfileGuideStep, choice: 'avatar' | 'banner', confirmed: boolean): ProfileGuideStep {
  if (!confirmed || step !== choice) return step;
  return step === 'avatar' ? 'banner' : 'done';
}