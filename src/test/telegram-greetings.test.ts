import { describe, expect, it } from 'vitest';
import { telegramGreeting } from '@/lib/telegram-greetings';

const morning = 'https://exgame.app/gaming-notifications/morning.jpg';
const source = '☀️ Bună dimineața! EX GAMING îți dorește o zi frumoasă.';
describe('scheduled Telegram greetings', () => {
  it('rotates twelve morning wishes and three photos without adjacent repeats', () => {
    const greetings = Array.from({ length: 12 }, (_, i) => telegramGreeting(morning, source, 'ro', `2026-11-${String(i + 1).padStart(2, '0')}T07:00:00Z`));
    expect(new Set(greetings.map(g => g?.text)).size).toBe(12);
    expect(new Set(greetings.map(g => g?.photo)).size).toBe(3);
    greetings.forEach((g, i) => {
      expect(g?.photo).toMatch(/^https:\/\/exgame\.app\/__l5e\/assets-v1\//);
      if (i > 0) expect(g?.photo).not.toBe(greetings[i - 1]?.photo);
    });
  });
  it.each([
    ['day', '🎮 O pauză pentru EX GAMING?'],
    ['evening', '🌙 Seară plăcută din partea EX GAMING!'],
  ])('rotates seven %s wishes', (kind, text) => {
    const variants = Array.from({ length: 7 }, (_, i) => telegramGreeting(`https://exgame.app/gaming-notifications/${kind}.jpg`, text, 'ro', `2026-11-0${i + 1}T12:00:00Z`)?.text);
    expect(new Set(variants).size).toBe(7);
  });
  it('uses the queued date, remains stable on retry and supports Russian', () => {
    const first = telegramGreeting(morning, source, 'ro', '2026-11-30T07:00:00Z');
    expect(telegramGreeting(morning, source, 'ro', '2026-11-30T07:00:00Z')).toEqual(first);
    expect(telegramGreeting(morning, '☀️ Доброе утро! EX GAMING', 'ru', '2026-11-30T07:00:00Z')?.text).not.toBe(first?.text);
    expect(telegramGreeting(morning, source, 'ro', '2026-11-29T23:00:00Z')).toEqual(first);
  });
  it('never alters wheel reminders, administrator messages or invalid dates', () => {
    expect(telegramGreeting(morning, 'Administrator announcement', 'ro', '2026-11-30')).toBeUndefined();
    expect(telegramGreeting('https://exgame.app/gaming-notifications/day.jpg', '❄️ Roata ta este disponibilă din nou!', 'ro', '2026-11-30')).toBeUndefined();
    expect(telegramGreeting(morning, source, 'ro', 'invalid')).toBeUndefined();
  });
});