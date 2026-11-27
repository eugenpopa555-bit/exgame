import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { confirmProfileGuideChoice, profileGuideKey, readProfileGuideStep, type ProfileGuideStep } from '@/lib/profile-guide';

export function useProfileGuide(userId: string | null | undefined) {
  const [step, setStep] = useState<ProfileGuideStep>('done');
  useEffect(() => {
    if (!userId) { setStep('done'); return; }
    try { setStep(readProfileGuideStep(localStorage.getItem(profileGuideKey(userId)))); }
    catch { setStep('avatar'); }
  }, [userId]);
  const persist = (next: ProfileGuideStep) => {
    setStep(next);
    if (userId) { try { localStorage.setItem(profileGuideKey(userId), next); } catch { /* Keep current visit usable. */ } }
  };
  return { step, restart: () => persist('avatar'), confirm: (choice: 'avatar' | 'banner') => persist(confirmProfileGuideChoice(step, choice, true)) };
}

type Position = { x: number; y: number; width: number; height: number; textTop: number; above: boolean };
export function ProfileGuide({ step, pickerOpen }: { step: ProfileGuideStep; pickerOpen: boolean }) {
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const [position, setPosition] = useState<Position | null>(null);
  useEffect(() => {
    if (step === 'done' || pickerOpen) { setPosition(null); return; }
    const target = document.querySelector<HTMLButtonElement>(`[data-profile-guide="${step}"]`);
    if (!target) return;
    const measure = () => {
      const r = target.getBoundingClientRect();
      const h = window.visualViewport?.height ?? innerHeight;
      const above = r.bottom + 140 > h;
      setPosition({ x: r.left, y: r.top, width: r.width, height: r.height, textTop: above ? Math.max(8, r.top - 126) : r.bottom + 14, above });
    };
    target.scrollIntoView({ block: 'center', behavior: 'instant' });
    target.focus({ preventScroll: true });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(target);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    window.visualViewport?.addEventListener('resize', measure);
    const blockOtherClicks = (e: Event) => {
      if (e.target instanceof Node && target.contains(e.target)) return;
      e.preventDefault(); e.stopImmediatePropagation(); target.focus({ preventScroll: true });
    };
    const trapKeys = (e: KeyboardEvent) => {
      if (e.key === 'Tab' || e.key === 'Escape' || !target.contains(document.activeElement)) {
        e.preventDefault(); e.stopImmediatePropagation(); target.focus({ preventScroll: true });
      }
    };
    const trapFocus = (e: FocusEvent) => {
      if (e.target instanceof Node && !target.contains(e.target)) target.focus({ preventScroll: true });
    };
    document.addEventListener('click', blockOtherClicks, true);
    document.addEventListener('keydown', trapKeys, true);
    document.addEventListener('focusin', trapFocus, true);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
      window.visualViewport?.removeEventListener('resize', measure);
      document.removeEventListener('click', blockOtherClicks, true);
      document.removeEventListener('keydown', trapKeys, true);
      document.removeEventListener('focusin', trapFocus, true);
    };
  }, [step, pickerOpen]);
  if (step === 'done' || pickerOpen || !position) return null;
  const { x, y, width, height, textTop, above } = position;
  return createPortal(<div className="fixed inset-0 z-[190] pointer-events-none" role="dialog" aria-modal="true" aria-label={L('Ghid de personalizare a profilului', 'Гид по оформлению профиля')}>
    <div className="gaming-guide-shade absolute left-0 top-0 w-full pointer-events-auto" style={{ height: Math.max(0, y) }} />
    <div className="gaming-guide-shade absolute left-0 pointer-events-auto" style={{ top: y, width: Math.max(0, x), height }} />
    <div className="gaming-guide-shade absolute right-0 pointer-events-auto" style={{ top: y, left: x + width, height }} />
    <div className="gaming-guide-shade absolute bottom-0 left-0 w-full pointer-events-auto" style={{ top: y + height }} />
    <div className="profile-guide-outline absolute" style={{ left: x, top: y, width, height }} />
    <div className="absolute left-4 right-4 mx-auto max-w-sm text-center text-foreground" style={{ top: textTop }} role="status">
      {above ? null : <ArrowUp className="mx-auto mb-2 h-6 w-6 text-secondary" />}
      <p className="text-xs font-semibold text-secondary">{step === 'avatar' ? '1 / 2' : '2 / 2'}</p>
      <p className="mt-1 font-display text-base">{step === 'avatar' ? L('Apasă pe poza ta', 'Нажми на своё фото') : L('Apasă pe pictograma fundalului', 'Нажми на значок фона')}</p>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step === 'avatar' ? L('Alege un avatar sau o poză din telefon pentru a continua.', 'Выбери аватар или фото с телефона, чтобы продолжить.') : L('Alege fundalul profilului pentru a încheia ghidul.', 'Выбери фон профиля, чтобы завершить гид.')}</p>
      {above && <ArrowDown className="mx-auto mt-2 h-6 w-6 text-secondary" />}
    </div>
  </div>, document.body);
}
