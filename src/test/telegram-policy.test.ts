import { describe, expect, it } from 'vitest';
import { confirmedKwResult, telegramStartToken, telegramUpdate } from '@/lib/telegram-policy';

describe('Telegram linking and confirmed KW results', () => {
  it('accepts only the one-time linking start command, not arbitrary messages', () => {
    expect(telegramStartToken('/start ' + 'a'.repeat(64))).toBe('a'.repeat(64));
    expect(telegramStartToken('/start 12345')).toBeNull();
    expect(telegramStartToken('hello')).toBeNull();
  });
  it('rejects group chats so private alerts cannot bind to a group', () => {
    expect(telegramUpdate.safeParse({ update_id: 1, message: { text: '/start', chat: { id: -1, type: 'group' }, from: { id: 1, is_bot: false } } }).success).toBe(false);
  });
  it('shows the first clan as winner only when both leaders agree', () => {
    expect(confirmedKwResult('win', 'loss', true)).toBe('from');
    expect(confirmedKwResult('win', null, true)).toBeNull();
  });
  it('shows the second clan as winner when both leaders agree', () => {
    expect(confirmedKwResult('loss', 'win', true)).toBe('to');
  });
  it('does not invent a winner when reports conflict or teams were not ready', () => {
    expect(confirmedKwResult('win', 'win', true)).toBeNull();
    expect(confirmedKwResult('loss', 'loss', true)).toBeNull();
    expect(confirmedKwResult('win', 'loss', false)).toBeNull();
  });
});