/** The translator turns the speech around the player into the lines shown on their screen. */
import { voiceTurns, type VoiceFragment } from './ex-ai-voice';

export type TranslateFragment = VoiceFragment;

/** One translation, together with the words it came from. */
export type TranslateLine = { id: string; original: string; text: string };

export const TRANSLATE_LINES_MAX = 60;

/**
 * Pairs every translation the voice produced with the spoken words right before it.
 * A translation with nothing behind it is still shown: the player needs to see it.
 */
export function translateLines(fragments: TranslateFragment[]): TranslateLine[] {
  const lines: TranslateLine[] = [];
  let original = '';
  for (const turn of voiceTurns(fragments)) {
    if (turn.role === 'user') { original = turn.text.trim(); continue; }
    const text = turn.text.trim();
    if (!text) continue;
    lines.push({ id: turn.id, original, text });
    original = '';
  }
  return lines.slice(-TRANSLATE_LINES_MAX);
}

/** The languages the translator can work between; the owner's own languages come first. */
export const TRANSLATE_LANGS = [
  { code: 'ro', ro: 'Română', ru: 'Румынский', name: 'română' },
  { code: 'ru', ro: 'Rusă', ru: 'Русский', name: 'rusă' },
  { code: 'en', ro: 'Engleză', ru: 'Английский', name: 'engleză' },
  { code: 'uk', ro: 'Ucraineană', ru: 'Украинский', name: 'ucraineană' },
  { code: 'nl', ro: 'Olandeză', ru: 'Нидерландский', name: 'olandeză' },
  { code: 'de', ro: 'Germană', ru: 'Немецкий', name: 'germană' },
  { code: 'fr', ro: 'Franceză', ru: 'Французский', name: 'franceză' },
  { code: 'it', ro: 'Italiană', ru: 'Итальянский', name: 'italiană' },
  { code: 'es', ro: 'Spaniolă', ru: 'Испанский', name: 'spaniolă' },
  { code: 'pt', ro: 'Portugheză', ru: 'Португальский', name: 'portugheză' },
  { code: 'pl', ro: 'Poloneză', ru: 'Польский', name: 'poloneză' },
  { code: 'tr', ro: 'Turcă', ru: 'Турецкий', name: 'turcă' },
] as const;

export type TranslateLang = (typeof TRANSLATE_LANGS)[number]['code'];
/** The two sides of a conversation: the player's language and the language of the people around them. */
export type TranslatePair = { mine: TranslateLang; theirs: TranslateLang };

export function isTranslateLang(value: unknown): value is TranslateLang {
  return TRANSLATE_LANGS.some((lang) => lang.code === value);
}

export function translateLangName(code: TranslateLang): string {
  return TRANSLATE_LANGS.find((lang) => lang.code === code)?.name ?? code;
}

/**
 * Settles the pair a session runs with. Anything unknown falls back to the app language and
 * English, and the two sides are never the same language: there would be nothing to translate.
 */
export function translatePair(mine: unknown, theirs: unknown, ru: boolean): TranslatePair {
  const own: TranslateLang = isTranslateLang(mine) ? mine : ru ? 'ru' : 'ro';
  const other: TranslateLang = isTranslateLang(theirs) && theirs !== own ? theirs : own === 'en' ? (ru ? 'ru' : 'ro') : 'en';
  return { mine: own, theirs: other };
}
