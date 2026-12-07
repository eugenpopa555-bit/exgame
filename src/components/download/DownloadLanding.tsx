import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Check, Compass, Copy, Download, ExternalLink, Globe, PlusSquare, Share, Smartphone } from 'lucide-react';
import heroPortrait from '@/assets/download-hero-portrait.jpg.asset.json';
import heroWide from '@/assets/download-hero-wide.jpg.asset.json';
import tournamentArt from '@/assets/tournament-arena.jpg';
import clanArt from '@/assets/kw-room.jpg';
import gamesArt from '@/assets/winter-gaming-entry.jpg';
import { useI18n } from '@/lib/i18n';
import { DOWNLOAD_PATHS, type DownloadLang } from '@/lib/download-seo';

const SAFARI_URL = 'https://exgame.app';

function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`dl-wordmark ${className}`}>
      E<span className="dl-wordmark-accent">X</span> GAMING
    </span>
  );
}

export function DownloadLanding({ lang }: { lang: DownloadLang }) {
  const { lang: appLang, setLang } = useI18n();
  const ru = lang === 'ru';
  const [copied, setCopied] = useState(false);

  // The address decides the page language; keep the document language in step with it.
  useEffect(() => {
    const frame = requestAnimationFrame(() => { document.documentElement.lang = lang; });
    return () => cancelAnimationFrame(frame);
  }, [lang, appLang]);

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

  const features = ru
    ? [
        { art: clanArt, title: 'Кланы', text: 'Твой клан Free Fire, клановые войны и общий чат.' },
        { art: tournamentArt, title: 'Турниры', text: 'Рейтинги кланов и призы для лучших.' },
        { art: gamesArt, title: 'Игры', text: 'Колесо удачи, гонки, шашки и другие игры.' },
      ]
    : [
        { art: clanArt, title: 'Clanuri', text: 'Clanul tău Free Fire, războaie între clanuri și chat comun.' },
        { art: tournamentArt, title: 'Turnee', text: 'Clasamentele clanurilor și premii pentru cei mai buni.' },
        { art: gamesArt, title: 'Jocuri', text: 'Roata norocului, curse, dame și alte jocuri.' },
      ];

  const cta = ru ? 'СКАЧАТЬ БЕСПЛАТНО' : 'DESCARCĂ GRATUIT';

  return (
    <main className="dl-page min-h-dvh">
      <header className="dl-bar sticky top-0 z-30">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-5 md:h-[4.5rem] md:px-10">
          <Wordmark className="text-2xl md:text-3xl" />
          <div className="flex items-center gap-3">
            <nav aria-label={ru ? 'Язык' : 'Limbă'} className="dl-lang flex items-center gap-1 rounded-full p-1">
              <Globe className="ml-1.5 h-4 w-4 opacity-70" aria-hidden />
              <Link to={DOWNLOAD_PATHS.ro} onClick={() => setLang('ro')} hrefLang="ro" aria-current={!ru ? 'page' : undefined} className="dl-lang-item">RO</Link>
              <Link to={DOWNLOAD_PATHS.ru} onClick={() => setLang('ru')} hrefLang="ru" aria-current={ru ? 'page' : undefined} className="dl-lang-item">RU</Link>
            </nav>
            <a href="#instalare" className="dl-cta hidden h-10 items-center px-6 text-sm md:inline-flex">{cta}</a>
          </div>
        </div>
      </header>

      <section className="dl-hero relative overflow-hidden">
        <picture>
          <source media="(min-width: 768px)" srcSet={heroWide.url} />
          <img
            src={heroPortrait.url}
            alt={ru ? 'EX GAMING — боец и ледяной дракон' : 'EX GAMING — luptător și dragon de gheață'}
            width={1008}
            height={1792}
            fetchPriority="high"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover object-top md:object-center"
          />
        </picture>
        <div className="dl-hero-shade absolute inset-0" aria-hidden />
        <div className="relative mx-auto flex h-full max-w-7xl flex-col items-center justify-end px-5 pb-24 text-center md:items-start md:justify-center md:px-10 md:pb-0 md:text-left">
          <h1 className="flex flex-col items-center md:items-start">
            <Wordmark className="text-[3.25rem] leading-none sm:text-7xl md:text-8xl" />
            <span className="dl-tagline mt-3 text-xl sm:text-2xl md:text-3xl">
              {ru ? 'ИГРАЙ В СВОЁМ СТИЛЕ' : 'JOACĂ ÎN STILUL TĂU'}
            </span>
          </h1>
          <p className="sr-only">
            {ru ? 'Скачать приложение EX GAME на Android и iPhone' : 'Descarcă aplicația EX GAME pentru Android și iPhone'}
          </p>
          <a href="#instalare" className="dl-cta mt-8 inline-flex h-14 items-center px-10 text-lg md:hidden">{cta}</a>
          <div className="mt-8 hidden gap-4 md:flex">
            <a href="/Exgame.apk" download="Exgame.apk" className="dl-store">
              <Smartphone className="h-7 w-7" aria-hidden />
              <span><small>{ru ? 'Скачать для' : 'Descarcă pentru'}</small>Android</span>
            </a>
            <a href="#iphone" className="dl-store">
              <Compass className="h-7 w-7" aria-hidden />
              <span><small>{ru ? 'Установить на' : 'Instalează pe'}</small>iPhone</span>
            </a>
          </div>
        </div>
        <div className="dl-hero-edge-line" aria-hidden />
        <div className="dl-hero-edge" aria-hidden />
      </section>

      <section id="instalare" className="dl-light scroll-mt-16 px-5 py-12 md:px-10 md:py-20">
        <div className="mx-auto max-w-5xl">
          <h2 className="dl-heading text-center text-3xl md:text-5xl">
            {ru ? 'ВЫБЕРИ' : 'ALEGE'} <span className="dl-heading-accent">{ru ? 'УСТРОЙСТВО' : 'TELEFONUL'}</span>
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-center text-sm leading-relaxed opacity-75 md:text-base">
            {ru
              ? 'EX GAME (EX GAMING) — сообщество Free Fire с кланами, турнирами, играми и чатом. Скачай APK для Android или добавь exgame.app на главный экран iPhone через Safari.'
              : 'EX GAME (EX GAMING) este comunitatea Free Fire cu clanuri, turnee, jocuri și chat. Descarcă aplicația APK pentru Android sau adaugă exgame.app pe ecranul principal al iPhone-ului din Safari.'}
          </p>

          <div className="mt-10 grid gap-6 md:grid-cols-2">
            <article className="dl-card flex flex-col justify-between p-6">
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
              <a href="/Exgame.apk" download="Exgame.apk" className="dl-cta mt-8 flex h-13 w-full items-center justify-center gap-2 py-3.5 text-base">
                <Download className="h-5 w-5" />
                {ru ? 'Скачать для Android (APK)' : 'Descarcă pentru Android (APK)'}
              </a>
            </article>

            <article id="iphone" className="dl-card flex scroll-mt-20 flex-col justify-between p-6">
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
            </article>
          </div>
        </div>
      </section>

      <section className="dl-dark px-5 py-12 md:px-10 md:py-20">
        <div className="mx-auto max-w-5xl">
          <h2 className="dl-heading text-3xl md:text-5xl">
            {ru ? 'ЧТО ВНУТРИ' : 'CE GĂSEȘTI'} <span className="dl-heading-accent">EX GAMING</span>
          </h2>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {features.map((feature) => (
              <article key={feature.title} className="dl-feature overflow-hidden">
                <img src={feature.art} alt="" width={640} height={360} loading="lazy" decoding="async" className="aspect-video w-full object-cover" />
                <div className="p-4">
                  <h3 className="dl-feature-title font-display text-xl">{feature.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{feature.text}</p>
                </div>
              </article>
            ))}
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
