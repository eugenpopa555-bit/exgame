import { describe, expect, it } from 'vitest';
import { aiAccountIdeaCards, aiPhoneFacts, aiIdeaBrand, aiIdeaCards, aiIdeaSets, aiInterests, aiPhoneName } from '@/lib/ex-ai-ideas';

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
  it('gives the separate EX AI app everyday cards in the page language, not Free Fire ones', () => {
    for (const lang of ['ro', 'ru', 'en'] as const) {
      const cards = aiAccountIdeaCards(lang, { name: '', games: [] });
      expect(cards.length).toBeGreaterThanOrEqual(12);
      expect(cards.some((c) => /free fire/i.test(c.title + c.hint + c.prompt))).toBe(false);
      expect(new Set(cards.map((c) => c.title)).size).toBe(cards.length);
    }
    expect(aiAccountIdeaCards('en', { name: '', games: [] }).map((c) => c.title)).toContain('Recommend 3 films');
  });
  it('uses the phone name and the games found on the phone', () => {
    const phone = aiPhoneFacts({ brand: 'samsung', model: 'SM-S908E', games: ['PUBG MOBILE', 'Minecraft', 'PUBG MOBILE', '<script>'] });
    expect(phone).toEqual({ name: 'Samsung SM-S908E', games: ['PUBG MOBILE', 'Minecraft', 'script'] });
    const cards = aiAccountIdeaCards('en', phone);
    expect(cards.map((c) => c.title)).toEqual(expect.arrayContaining(['Tips for PUBG MOBILE', 'Tips for Samsung SM-S908E', 'Minecraft news']));
    expect(cards.find((c) => c.title === 'New games for you')!.prompt).toContain('PUBG MOBILE, Minecraft');
  });
  it('treats a missing or broken phone note as an unknown phone', () => {
    expect(aiPhoneFacts(null)).toEqual({ name: '', games: [] });
    expect(aiPhoneFacts({ brand: 5, games: 'x' })).toEqual({ name: '', games: [] });
  });
});
