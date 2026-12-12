import { useEffect, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Check, Compass, Copy, Download, ExternalLink, Globe, Monitor, PlusSquare, Share, ShieldCheck, Smartphone } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { pcApkAvailable } from '@/lib/apk-release.functions';
import { PC_APK_FILE } from '@/lib/apk-info';
import poster from '@/assets/free-fire-poster.jpg.asset.json';
import posterWide from '@/assets/free-fire-poster-panorama-v4.jpg.asset.json';
import { useI18n } from '@/lib/i18n';
import { DOWNLOAD_PATHS, type DownloadLang } from '@/lib/download-seo';
import { FREE_FIRE_SITE, freeFireStoreUrl } from '@/lib/free-fire-store';
import freeFireWordmark from '@/assets/free-fire-wordmark.png.asset.json';
import { Embers, useLandingEffects } from './landing-effects';
import { chromeIntentUrl, inAppBrowser } from '@/lib/in-app-browser';

const SAFARI_URL = 'https://exgame.app';

function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`dl-wordmark ${className}`}>
      E<span className="dl-wordmark-accent">X</span> GAMING
    </span>
  );
}

/** Top-bar wordmark: the owner's own uploaded picture, shown unchanged. */
function FreeFireMark({ className = '' }: { className?: string }) {
  return <img src={freeFireWordmark.url} alt="FREE FIRE" width={900} height={151} decoding="async" className={`block w-auto ${className}`} />;
}

export function DownloadLanding({ lang }: { lang: DownloadLang }) {
  const { lang: appLang, setLang } = useI18n();
  const ru = lang === 'ru';
  const [copied, setCopied] = useState(false);
  const [accepted, setAccepted] = useState(true);
  const pageRef = useRef<HTMLElement>(null);
  useLandingEffects(pageRef);
  // The drawn FREE TO PLAY button opens Free Fire in the store that matches the visitor's phone.
  const [storeUrl, setStoreUrl] = useState(FREE_FIRE_SITE);
  useEffect(() => { setStoreUrl(freeFireStoreUrl(navigator.userAgent, navigator.maxTouchPoints)); }, []);

  // The address decides the page language; keep the document language in step with it.
  useEffect(() => {
    const frame = requestAnimationFrame(() => { document.documentElement.lang = lang; });
    return () => cancelAnimationFrame(frame);
  }, [lang, appLang]);

  // Instagram, TikTok and similar apps open links in their own browser, which cannot save an APK.
  const [hostApp, setHostApp] = useState<string | null>(null);
  const [android, setAndroid] = useState(false);
  const [pageCopied, setPageCopied] = useState(false);
  useEffect(() => { setHostApp(inAppBrowser(navigator.userAgent)); setAndroid(/Android/i.test(navigator.userAgent)); }, []);
  const pcCheck = useServerFn(pcApkAvailable);
  const pc = useQuery({ queryKey: ['pc-apk'], queryFn: () => pcCheck(), staleTime: 5 * 60_000, retry: false }).data?.versionName ?? null;
  const pageUrl = `https://exgame.app${DOWNLOAD_PATHS[lang]}`;
  const copyPage = async () => {
    try { await navigator.clipboard.writeText(pageUrl); setPageCopied(true); setTimeout(() => setPageCopied(false), 2000); } catch { setPageCopied(false); }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(SAFARI_URL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const androidSteps = ru
    ? ['Скачай Exgame.apk.', 'Открой файл в загрузках телефона.', 'Разреши установку из браузера и нажми «Установить».']
    : ['Descarcă Exgame.apk.', 'Deschide fișierul din Descărcări.', 'Permite instalarea din browser și apasă „Instalează”.'];

  const iphoneSteps = ru
    ? [
        { icon: Compass, title: '1. Открой в Safari', text: 'Нажми кнопку ниже или вставь ссылку exgame.app в браузер Safari.' },
        { icon: Share, title: '2. Нажми «Поделиться»', text: 'Внизу экрана Safari нажми значок квадрата со стрелкой вверх.' },
        { icon: PlusSquare, title: '3. «На экран «Домой»»', text: 'Прокрути меню вниз и выбери «На экран «Домой»».' },
        { icon: Check, title: '4. Нажми «Добавить»', text: 'Иконка EX GAMING появится на экране iPhone как обычное приложение.' },
      ]
    : [
        { icon: Compass, title: '1. Deschide în Safari', text: 'Apasă butonul de mai jos sau deschide linkul exgame.app în Safari.' },
        { icon: Share, title: '2. Apasă „Distribuie”', text: 'În partea de jos din Safari, apasă iconița pătrat cu săgeată în sus.' },
        { icon: PlusSquare, title: '3. „Adaugă la ecranul principal”', text: 'Derulează meniul în jos și alege „Adaugă la ecranul principal”.' },
        { icon: Check, title: '4. Apasă „Adaugă”', text: 'Iconița EX GAMING va apărea pe ecranul iPhone ca o aplicație normală.' },
      ];

  const cta = ru ? 'СКАЧАТЬ БЕСПЛАТНО' : 'DESCARCĂ GRATUIT';

  return (
    <main ref={pageRef} className="dl-page min-h-dvh">
      <header className="dl-bar sticky top-0 z-30">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-5 md:h-[4.5rem] md:px-10">
          <FreeFireMark className="h-7 md:h-9" />
          <div className="flex items-center gap-3">
            <nav aria-label={ru ? 'Язык' : 'Limbă'} className="dl-lang flex items-center gap-1 rounded-full p-1">
              <Globe className="ml-1.5 h-4 w-4 opacity-70" aria-hidden />
              <Link to={DOWNLOAD_PATHS.ro} onClick={() => setLang('ro')} hrefLang="ro" aria-current={!ru ? 'page' : undefined} className="dl-lang-item">RO</Link>
              <Link to={DOWNLOAD_PATHS.ru} onClick={() => setLang('ru')} hrefLang="ru" aria-current={ru ? 'page' : undefined} className="dl-lang-item">RU</Link>
            </nav>
            <a href="#instalare" className="dl-cta dl-shine hidden h-10 items-center px-6 text-sm md:inline-flex">{cta}</a>
          </div>
        </div>
      </header>

      <section className="dl-hero relative overflow-hidden">
        <h1 className="sr-only">
          {ru ? 'Скачать приложение EX GAME (EX GAMING) на Android и iPhone' : 'Descarcă aplicația EX GAME (EX GAMING) pentru Android și iPhone'}
        </h1>
        <img src={poster.url} alt="" aria-hidden className="dl-hero-backdrop" />
        <div className="dl-poster-stage relative z-10">
        <div className="dl-poster relative mx-auto" data-tilt="3">
          <picture>
          <source media="(min-width: 768px)" srcSet={posterWide.url} />
          <img
            src={poster.url}
            alt="Free Fire — Battle in Style"
            width={941}
            height={1672}
            fetchPriority="high"
            decoding="async"
            className="block h-full w-full"
          />
          </picture>
          <a
            href={storeUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={ru ? 'FREE TO PLAY — открыть Free Fire в магазине приложений' : 'FREE TO PLAY — deschide Free Fire în magazinul de aplicații'}
            className="dl-poster-play"
          />
          <span className="dl-glare" aria-hidden />
        </div>
        </div>
        <Embers />
        <div className="dl-hero-edge-line" aria-hidden />
        <div className="dl-hero-edge" aria-hidden />
      </section>

      <section id="instalare" className="dl-light relative scroll-mt-16 overflow-hidden px-5 py-12 md:px-10 md:py-20">
        <div className="dl-floor" aria-hidden><div className="dl-floor-grid" /></div>
        <div className="relative mx-auto max-w-5xl">
          <div data-reveal className="dl-reveal dl-intro-wrap">
            <span className="dl-slashes dl-intro-tag" aria-hidden><i /><i /><i /></span>
            <div className="dl-intro">
              <div className="dl-intro-panel">
                <span className="dl-intro-glint" aria-hidden />
                <h2 className="dl-heading relative text-3xl md:text-5xl">
                  {ru ? 'ВЫБЕРИ' : 'ALEGE'} <span className="dl-heading-accent">{ru ? 'УСТРОЙСТВО' : 'TELEFONUL'}</span>
                </h2>
                <div className="dl-sweep" aria-hidden>
                  <span className="dl-slashes"><i /><i /><i /></span>
                  <span className="dl-sweep-bar" />
                </div>
                <p className="relative mx-auto mt-5 max-w-3xl text-center text-base leading-relaxed md:mt-7 md:text-xl">
                  {ru
                    ? 'EX GAME — сообщество Free Fire с кланами, турнирами, играми и чатом. Скачай приложение для Android или добавь его на главный экран iPhone через Safari.'
                    : 'EX GAME este comunitatea Free Fire cu clanuri, turnee, jocuri și chat. Descarcă aplicația pentru Android sau adaug-o pe ecranul principal al iPhone-ului din Safari.'}
                </p>
              </div>
            </div>
            <span className="dl-slashes dl-intro-tag dl-intro-tag-end" aria-hidden><i /><i /><i /></span>
          </div>

          <div data-reveal className="dl-reveal dl-terms-wrap mt-8 md:mt-10">
            <div className="dl-terms">
              <div className="dl-terms-panel">
                <span className="dl-terms-glint" aria-hidden />
                <div className="dl-terms-top">
                  <span className="dl-terms-shield" aria-hidden><ShieldCheck strokeWidth={2.2} /></span>
                  <span className="dl-terms-rule" aria-hidden />
                  <div className="min-w-0">
                    <h2 className="dl-terms-title">{ru ? 'Условия безопасности и использования' : 'Termeni de securitate și utilizare'}</h2>
                    <p className="dl-terms-text">
                      {ru ? 'Продолжая, ты подтверждаешь, что прочитал и согласен с ' : 'Prin continuare, confirmi că ai citit și ești de acord cu '}
                      <Link to="/termeni" className="dl-terms-link">{ru ? 'Условиями использования' : 'Termenii de utilizare'}</Link>
                      {ru ? ' и ' : ' și '}
                      <Link to="/confidentialitate" className="dl-terms-link">{ru ? 'Политикой конфиденциальности' : 'Politica de confidențialitate'}</Link>.
                    </p>
                  </div>
                </div>
                <label className="dl-terms-accept">
                  <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} className="dl-terms-input" />
                  <span className="dl-terms-box" aria-hidden><Check strokeWidth={3.5} /></span>
                  <span>
                    {ru
                      ? 'Принимаю условия безопасности, Условия использования и Политику конфиденциальности.'
                      : 'Accept termenii de securitate, Termenii de utilizare și Politica de confidențialitate.'}
                  </span>
                </label>
              </div>
            </div>
          </div>

          <div className="dl-stage mt-10 grid gap-6 md:grid-cols-2">
            <div data-reveal className="dl-reveal dl-reveal-3d">
            <article data-tilt="6" className="dl-card dl-tilt flex h-full flex-col justify-between p-6">
              <div>
                <div className="flex items-center gap-3">
                  <div className="dl-card-icon"><Smartphone className="h-6 w-6" /></div>
                  <div>
                    <h3 className="font-display text-xl">Android</h3>
                    <p className="text-sm opacity-70">{ru ? 'Прямая загрузка APK' : 'Descărcare directă APK'}</p>
                  </div>
                </div>
                <p className="mt-5 text-sm leading-relaxed opacity-80">
                  {ru
                    ? 'Нажми кнопку ниже, чтобы скачать файл Exgame.apk. После загрузки открой его и подтверди установку.'
                    : 'Apasă butonul de mai jos pentru a descărca fișierul Exgame.apk. După descărcare, deschide-l și confirmă instalarea.'}
                </p>
                <ol className="mt-5 space-y-2.5 text-sm">
                  {androidSteps.map((step, index) => (
                    <li key={step} className="flex items-start gap-2.5">
                      <span className="dl-step-num">{index + 1}</span>
                      <span className="opacity-80">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
              {hostApp && <div role="note" className="mt-6 rounded-xl border border-amber-400/50 bg-amber-400/10 p-3 text-sm">
                <p className="font-semibold">{ru ? `Ты открыл страницу внутри ${hostApp}` : `Ai deschis pagina în ${hostApp}`}</p>
                <p className="mt-1 opacity-80">{ru ? 'Здесь файл не скачивается. Открой страницу в Chrome и нажми кнопку ещё раз.' : 'Aici fișierul nu se descarcă. Deschide pagina în Chrome și apasă din nou butonul.'}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {android && <a href={chromeIntentUrl(pageUrl)} className="dl-cta flex h-10 flex-1 items-center justify-center gap-2 px-3 text-sm"><Globe className="h-4 w-4" />{ru ? 'Открыть в Chrome' : 'Deschide în Chrome'}</a>}
                  <button type="button" onClick={() => void copyPage()} className="flex h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-white/25 px-3 text-sm">
                    {pageCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{pageCopied ? (ru ? 'Скопировано' : 'Copiat') : (ru ? 'Скопировать ссылку' : 'Copiază linkul')}
                  </button>
                </div>
              </div>}
              <a href="/Exgame.apk" download="Exgame.apk" className="dl-cta dl-shine mt-4 flex h-13 w-full items-center justify-center gap-2 py-3.5 text-base">
                <Download className="h-5 w-5" />
                {ru ? 'Скачать для Android (APK)' : 'Descarcă pentru Android (APK)'}
              </a>
              {pc && <>
                <a href="/Exgame-PC.apk" download={PC_APK_FILE} className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-white/30 px-3 text-sm font-semibold">
                  <Monitor className="h-5 w-5" />
                  {ru ? 'Скачать для BlueStacks (ПК)' : 'Descarcă pentru BlueStacks (PC)'}
                </a>
                <p className="mt-2 text-center text-xs opacity-70">{ru ? `Версия ${pc} — только для эмулятора на компьютере, не для телефона.` : `Versiunea ${pc} — doar pentru emulator pe calculator, nu pentru telefon.`}</p>
              </>}
              <span className="dl-glare" aria-hidden />
            </article>
            </div>

            <div data-reveal className="dl-reveal dl-reveal-3d dl-reveal-late">
            <article id="iphone" data-tilt="6" className="dl-card dl-tilt flex h-full scroll-mt-20 flex-col justify-between p-6">
              <div>
                <div className="flex items-center gap-3">
                  <div className="dl-card-icon"><Compass className="h-6 w-6" /></div>
                  <div>
                    <h3 className="font-display text-xl">iPhone (Safari)</h3>
                    <p className="text-sm opacity-70">{ru ? 'Добавить на экран «Домой»' : 'Adaugă pe ecranul principal'}</p>
                  </div>
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                  <a href={SAFARI_URL} target="_blank" rel="noopener noreferrer" className="dl-cta flex h-11 flex-1 items-center justify-center gap-2 px-4 text-sm">
                    <ExternalLink className="h-4 w-4" />
                    {ru ? 'Открыть в Safari' : 'Deschide în Safari'}
                  </a>
                  <button type="button" onClick={copyLink} className="dl-ghost flex h-11 items-center gap-2 px-3.5 text-sm">
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    <span>{copied ? (ru ? 'Скопировано' : 'Copiat') : (ru ? 'Копировать' : 'Copiază')}</span>
                  </button>
                </div>
                <p className="mt-2 break-all text-xs opacity-60">{SAFARI_URL}</p>
                <ol className="mt-5 space-y-3">
                  {iphoneSteps.map((step) => {
                    const Icon = step.icon;
                    return (
                      <li key={step.title} className="dl-step flex items-start gap-3 p-3">
                        <div className="dl-step-icon"><Icon className="h-4 w-4" /></div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold">{step.title}</p>
                          <p className="mt-0.5 text-xs leading-relaxed opacity-70">{step.text}</p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
              <div className="dl-step mt-5 flex items-center gap-3 p-3">
                <img src="/apple-touch-icon.png" alt="EX GAMING" width={40} height={40} loading="lazy" className="h-10 w-10 rounded-xl object-cover" />
                <p className="text-xs opacity-70">
                  {ru
                    ? 'После добавления приложение открывается на весь экран прямо с рабочего стола iPhone.'
                    : 'După adăugare, aplicația se deschide pe tot ecranul direct de pe ecranul principal al iPhone-ului.'}
                </p>
              </div>
              <span className="dl-glare" aria-hidden />
            </article>
            </div>
          </div>
        </div>
      </section>

      <footer className="dl-bar px-5 py-8 text-center md:px-10">
        <Wordmark className="text-2xl" />
        <p className="mx-auto mt-3 max-w-xl text-xs text-muted-foreground">
          {ru
            ? 'EX GAMING — независимое сообщество игроков. Не связано с Garena и Free Fire.'
            : 'EX GAMING este o comunitate independentă de jucători. Nu este afiliată cu Garena sau Free Fire.'}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">© EX GAMING</p>
      </footer>
    </main>
  );
}
