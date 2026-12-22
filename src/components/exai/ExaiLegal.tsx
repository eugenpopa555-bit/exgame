import { useEffect, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import type { AccountUi } from '@/lib/exai-account';
import { EXAI_CONTACT, EXAI_FAQ, EXAI_LEGAL_UPDATED, EXAI_PRIVACY, EXAI_TERMS, LANG_KEY, parseLangChoice, pick3, type LangChoice } from '@/lib/exai-legal';
import { phoneUi } from './GuestTranslate';

export type LegalKind = 'privacy' | 'terms';
export const LEGAL_TITLE: Record<LegalKind, [string, string, string]> = {
  privacy: ['Politica de confidențialitate EX AI', 'Политика конфиденциальности EX AI', 'EX AI Privacy Policy'],
  terms: ['Termeni și condiții EX AI', 'Условия использования EX AI', 'EX AI Terms of Service'],
};
export const LANG_NAMES: Record<LangChoice, [string, string, string]> = { system: ['Limba sistemului', 'Язык системы', 'System language'], ro: ['Română', 'Română', 'Română'], ru: ['Русский', 'Русский', 'Русский'], en: ['English', 'English', 'English'] };
export const LANG_CHOICES: LangChoice[] = ['system', 'ro', 'ru', 'en'];

/** Addresses and e-mail inside the legal text become real links. */
function Linked({ text }: { text: string }) {
  const parts = text.split(/(https:\/\/[^\s)]+|[\w.+-]+@[\w-]+\.[\w.]+)/g);
  return <>{parts.map((part, index) => (part === EXAI_CONTACT ? <a key={index} href={`mailto:${part}`}>{part}</a> : part.startsWith('https://') ? <a key={index} href={part} target="_blank" rel="noopener noreferrer">{part.replace('https://', '')}</a> : part))}</>;
}

export function LegalText({ kind, ui }: { kind: LegalKind; ui: AccountUi }) {
  return <article className="exlegal-text">
    <p className="exlegal-date">{pick3(['Actualizat: ', 'Обновлено: ', 'Updated: '], ui)}{pick3(EXAI_LEGAL_UPDATED, ui)}</p>
    {(kind === 'privacy' ? EXAI_PRIVACY : EXAI_TERMS).map((section, index) => <section key={index}>
      <h2>{index + 1}. {pick3(section.title, ui)}</h2>
      {section.paras.map((para, at) => <p key={at}><Linked text={pick3(para, ui)} /></p>)}
    </section>)}
  </article>;
}

export function FaqText({ ui }: { ui: AccountUi }) {
  return <div className="exlegal-text exlegal-faq">{EXAI_FAQ.map((item, index) => <details key={index}><summary>{pick3(item.q, ui)}</summary><p>{pick3(item.a, ui)}</p></details>)}</div>;
}

/** The language of the EX AI pages: the phone's language until the person picks one. */
export function useExaiLang(): { ui: AccountUi; choice: LangChoice; choose: (to: LangChoice) => void } {
  const [choice, setChoice] = useState<LangChoice>('system');
  const [system, setSystem] = useState<AccountUi>('ro');
  useEffect(() => {
    setSystem(phoneUi());
    try { setChoice(parseLangChoice(localStorage.getItem(LANG_KEY))); } catch { /* The phone's language is used. */ }
  }, []);
  const choose = (to: LangChoice) => { setChoice(to); try { if (to === 'system') localStorage.removeItem(LANG_KEY); else localStorage.setItem(LANG_KEY, to); } catch { /* The choice holds until the page closes. */ } };
  return { ui: choice === 'system' ? system : choice, choice, choose };
}

/** The public page of one legal text: readable without an account, with the way back at the top left. */
export function LegalPage({ kind }: { kind: LegalKind }) {
  const { ui, choice, choose } = useExaiLang();
  const back = () => { if (window.history.length > 1 && document.referrer.startsWith(window.location.origin)) window.history.back(); else window.location.assign('/exai'); };
  return <main className="exai exlegal" lang={ui}>
    <header className="exglass-top">
      <button type="button" className="exglass-btn" aria-label={pick3(['Înapoi', 'Назад', 'Back'], ui)} onClick={back}><ChevronLeft /></button>
      <strong>EX AI</strong>
      <div className="exglass-tools exlegal-langs" role="group" aria-label={pick3(['Limbă', 'Язык', 'Language'], ui)}>{(['ro', 'ru', 'en'] as const).map((code) => <button key={code} type="button" className="exglass-pill" aria-pressed={(choice === 'system' ? ui : choice) === code} onClick={() => choose(code)}>{code.toUpperCase()}</button>)}</div>
    </header>
    <div className="exglass-body"><h1>{pick3(LEGAL_TITLE[kind], ui)}</h1><LegalText kind={kind} ui={ui} /></div>
  </main>;
}
