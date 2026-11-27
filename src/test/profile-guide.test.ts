import { describe, expect, it } from 'vitest';
import { confirmProfileGuideChoice, profileGuideKey, readProfileGuideStep } from '@/lib/profile-guide';

describe('profile spotlight choices', () => {
  it('starts with the avatar and isolates progress per player', () => {
    expect(readProfileGuideStep(null)).toBe('avatar');
    expect(profileGuideKey('a')).not.toBe(profileGuideKey('b'));
  });
  it('does not advance when a picker is cancelled or a save fails', () => {
    expect(confirmProfileGuideChoice('avatar', 'avatar', false)).toBe('avatar');
    expect(confirmProfileGuideChoice('banner', 'banner', false)).toBe('banner');
  });
  it('requires an avatar confirmation before the background', () => {
    expect(confirmProfileGuideChoice('avatar', 'banner', true)).toBe('avatar');
    expect(confirmProfileGuideChoice('avatar', 'avatar', true)).toBe('banner');
  });
  it('completes only after background confirmation and restores progress', () => {
    expect(confirmProfileGuideChoice('banner', 'banner', true)).toBe('done');
    expect(readProfileGuideStep('banner')).toBe('banner');
    expect(readProfileGuideStep('done')).toBe('done');
  });
});