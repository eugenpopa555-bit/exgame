import { describe, expect, it } from 'vitest';
import { aiIdeaBrand, aiIdeaCards, aiIdeaSets, aiInterests, aiPhoneName } from '@/lib/ex-ai-ideas';

describe('EX AI start cards', () => {
  it('learns favourite topics from earlier questions, most asked first', () => {
    expect(aiInterests(['Recomandă-mi un film', 'ce serial să văd', 'посоветуй песню'])).toEqual(['movies', 'music']);
  });
  it('shows three different cards per set and rotates through all of them', () => {
    const cards = aiIdeaCards(false, '');
    const sets = aiIdeaSets(cards, []);
    for (const set of sets) { expect(set).toHaveLength(3); expect(new Set(set).size).toBe(3); }
    expect(new Set(sets.flat()).size).toBe(cards.length);
  });
  it('opens every set with a card the player likes', () => {
    const sets = aiIdeaSets(aiIdeaCards(true, ''), ['movies']);
    for (const set of sets) expect(set[0]!.topic).toBe('movies');
  });
  it('names the phone detected by FF SENSI in the settings card', () => {
    const phone = aiPhoneName({ brand: 'Xiaomi', model: 'Redmi Note 12' });
    expect(phone).toBe('Xiaomi Redmi Note 12');
    expect(aiIdeaCards(false, phone).find((c) => c.topic === 'phone')!.prompt).toContain('Xiaomi Redmi Note 12');
    expect(aiPhoneName({ brand: 'Apple', model: 'Apple iPhone 15 Pro Max' })).toBe('Apple iPhone 15 Pro Max');
  });
});

describe('start card logos', () => {
  it('shows the logo of the platform the idea searches on', () => {
    for (const ru of [false, true]) {
      const cards = aiIdeaCards(ru, '');
      expect(aiIdeaBrand(cards.find((c) => c.topic === 'phone')!)).toBe('youtube');
      expect(aiIdeaBrand(cards.find((c) => c.icon === '🔥')!)).toBe('freefire');
      expect(aiIdeaBrand(cards.find((c) => c.topic === 'photo')!)).toBeNull();
      expect(aiIdeaBrand({ topic: 'games', prompt: 'Caută pe internet' })).toBe('google');
    }
  });
});
