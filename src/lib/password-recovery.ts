import { z } from 'zod';

export const TELEGRAM_RESET_SECONDS = 60;
export const recoveryIdentity = z.object({ uid: z.string().regex(/^\d{5,20}$/) });
export const recoveryRequest = z.object({ requestId: z.uuid(), secret: z.string().regex(/^[a-f0-9]{48}$/) });
export function recoverySeconds(expiresAt: string, now = Date.now()) {
  return Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 1000));
}

export function copiedRecoveryCode(text: string): string | null {
  const value = text.trim();
  return /^\d{6}$/.test(value) ? value : null;
}

export function telegramRecoveryMessage(code: string, lang: string) {
  if (!copiedRecoveryCode(code)) throw new Error('Invalid recovery code');
  const ru = lang === 'ru';
  return {
    text: ru
      ? `EX GAMING · Восстановление пароля\n\nКод: ${code}\nДействует 60 секунд с момента запроса.\n\n🚨 ВНИМАНИЕ: если вы не запрашивали восстановление, НЕ нажимайте «Скопировать код». Никому не сообщайте код. Игнорируйте это сообщение. Копирование не меняет пароль.`
      : `EX GAMING · Recuperarea parolei\n\nCod: ${code}\nValabil 60 de secunde de la cerere.\n\n🚨 ATENȚIE: dacă nu ai cerut tu recuperarea, NU apăsa „Copiază codul”. Nu transmite codul nimănui. Ignoră acest mesaj. Copierea nu schimbă parola.`,
    reply_markup: { inline_keyboard: [[{ text: ru ? '📋 Скопировать код' : '📋 Copiază codul', copy_text: { text: code } }]] },
  };
}

/** Characters that cannot be confused when read aloud or typed (no 0/O, 1/I/L). */
const TEMP_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const TEMP_PASSWORD_LENGTH = 8;
export const NEW_PASSWORD_MIN = 6;

/** Builds the administrator-issued temporary password from caller-supplied random bytes. */
export function temporaryPassword(bytes: Uint8Array): string {
  if (bytes.length < TEMP_PASSWORD_LENGTH) throw new Error('Not enough randomness');
  let out = '';
  for (let i = 0; i < TEMP_PASSWORD_LENGTH; i++) out += TEMP_ALPHABET[(bytes[i] ?? 0) % TEMP_ALPHABET.length];
  return out;
}

/** True while the signed-in account still uses a password chosen by the administrator. */
export function needsOwnPassword(appMetadata: Record<string, unknown> | null | undefined): boolean {
  return appMetadata?.['temp_password'] === true;
}
