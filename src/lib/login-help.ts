/** Wrong-password attempts in one visit before the sign-in screen offers to write to the administrator. */
export const LOGIN_HELP_AFTER = 3;
export const LOGIN_HELP_EMAIL = 'eugenpopa555@gmail.com';

export function loginHelpDue(failures: number): boolean {
  return failures >= LOGIN_HELP_AFTER;
}

/** The ready-made request the player copies or sends; it names only the ID, never a password. */
export function loginHelpMessage(uid: string, lang: string): { subject: string; body: string } {
  const id = uid.replace(/\D/g, '').slice(0, 20) || '—';
  return lang === 'ru'
    ? { subject: `EX GAMING · временный пароль · ID ${id}`, body: `Здравствуйте! Я забыл пароль от аккаунта EX GAMING.\nМой Free Fire ID: ${id}\nПришлите, пожалуйста, временный пароль.` }
    : { subject: `EX GAMING · parolă temporară · ID ${id}`, body: `Bună! Am uitat parola contului meu EX GAMING.\nID-ul meu Free Fire: ${id}\nVă rog să-mi trimiteți o parolă temporară.` };
}

export function loginHelpMailto(uid: string, lang: string): string {
  const m = loginHelpMessage(uid, lang);
  return `mailto:${LOGIN_HELP_EMAIL}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`;
}
