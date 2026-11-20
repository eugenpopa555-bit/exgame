import { expect, it } from 'vitest';
import { copiedRecoveryCode, telegramRecoveryMessage } from '../lib/password-recovery';

it('pastes only a complete six-digit code, never arbitrary clipboard text', () => {
  expect(copiedRecoveryCode(' 123456\n')).toBe('123456');
  expect(copiedRecoveryCode('12345')).toBeNull();
  expect(copiedRecoveryCode('1234567')).toBeNull();
  expect(copiedRecoveryCode('ID 123456')).toBeNull();
});

it('Telegram copy transfers only the code, without a login link or device secret', () => {
  const message = telegramRecoveryMessage('123456', 'ro');
  const button = message.reply_markup.inline_keyboard[0]?.[0];
  expect(button?.copy_text.text).toBe('123456');
  expect(button).not.toHaveProperty('url');
  expect(button).not.toHaveProperty('callback_data');
  expect(() => telegramRecoveryMessage('bad', 'ru')).toThrow();
});