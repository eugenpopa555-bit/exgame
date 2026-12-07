import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { Check, Compass, Copy, Download, ExternalLink, PlusSquare, Share, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';

const SAFARI_URL = 'https://exgame.app';

export const Route = createFileRoute('/descarca')({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: 'EX GAME — Descarcă aplicația EX GAMING pentru Android și iPhone' },
      { name: 'description', content: 'Descarcă EX GAME (EX GAMING) de pe exgame.app: aplicația APK pentru Android și pașii de instalare pe iPhone din Safari. Comunitatea Free Fire cu clanuri, turnee, jocuri și chat.' },
      { property: 'og:title', content: 'EX GAME — Descarcă aplicația EX GAMING pentru Android și iPhone' },
      { property: 'og:description', content: 'Descarcă EX GAME (EX GAMING) de pe exgame.app: aplicația APK pentru Android și pașii de instalare pe iPhone din Safari. Comunitatea Free Fire cu clanuri, turnee, jocuri și chat.' },
      { property: 'og:type', content: 'website' },
      { property: 'og:url', content: 'https://exgame.app/descarca' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
    links: [{ rel: 'canonical', href: 'https://exgame.app/descarca' }],
    scripts: [{ type: 'application/ld+json', children: JSON.stringify({
      '@context': 'https://schema.org', '@type': 'SoftwareApplication',
      name: 'EX GAMING', alternateName: 'EX GAME',
      url: 'https://exgame.app/descarca',
      downloadUrl: 'https://exgame.app/Exgame.apk',
      installUrl: 'https://exgame.app/descarca',
      applicationCategory: 'SocialNetworkingApplication',
      operatingSystem: 'Android, iOS',
      description: 'Comunitatea Free Fire cu clanuri, turnee, jocuri și chat. APK pentru Android; instalare pe iPhone din Safari.',
    }) }],
  }),
  component: DownloadAppPage,
});

function DownloadAppPage() {
  const { lang, setLang } = useI18n();
  const ru = lang === 'ru';
  const [copied, setCopied] = useState(false);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(SAFARI_URL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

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

  return (
    <main className="min-h-dvh bg-background px-4 py-6 text-foreground sm:px-6 sm:py-10">
      <div className="mx-auto max-w-4xl">
        <header className="mb-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img src="/icon-192.png" alt="EX GAMING" width={44} height={44} className="h-11 w-11 rounded-xl border border-border object-cover" />
            <div>
              <h1 className="font-display text-2xl tracking-wide sm:text-3xl">{ru ? 'Скачай EX GAMING' : 'Descarcă EX GAMING'}</h1>
              <p className="text-xs text-muted-foreground sm:text-sm">
                {ru ? 'Установка приложения на Android и iPhone' : 'Instalare aplicație pe Android și iPhone'}
              </p>
            </div>
          </div>
          <div className="flex rounded-lg border border-border bg-card p-1">
            <button
              type="button"
              onClick={() => setLang('ro')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${!ru ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}
            >
              RO
            </button>
            <button
              type="button"
              onClick={() => setLang('ru')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${ru ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}
            >
              RU
            </button>
          </div>
        </header>

        <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
          {ru
            ? 'EX GAME (EX GAMING) — сообщество Free Fire с кланами, турнирами, играми и чатом. Скачай APK для Android или добавь exgame.app на главный экран iPhone через Safari.'
            : 'EX GAME (EX GAMING) este comunitatea Free Fire cu clanuri, turnee, jocuri și chat. Descarcă aplicația APK pentru Android sau adaugă exgame.app pe ecranul principal al iPhone-ului din Safari.'}
        </p>

        <div className="grid gap-6 md:grid-cols-2">
          {/* Left: Android */}
          <section className="flex flex-col justify-between rounded-2xl border border-border bg-card p-6 shadow-lg">
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/15 text-primary">
                  <Smartphone className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="font-display text-xl">Android</h2>
                  <p className="text-sm text-muted-foreground">
                    {ru ? 'Прямая загрузка APK' : 'Descărcare directă APK'}
                  </p>
                </div>
              </div>

              <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
                {ru
                  ? 'Нажми кнопку ниже, чтобы скачать файл Exgame.apk. После загрузки открой его и подтверди установку.'
                  : 'Apasă butonul de mai jos pentru a descărca fișierul Exgame.apk. După descărcare, deschide-l și confirmă instalarea.'}
              </p>

              <ol className="mt-5 space-y-2.5 text-sm text-muted-foreground">
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-foreground">1</span>
                  <span>{ru ? 'Скачай Exgame.apk.' : 'Descarcă Exgame.apk.'}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-foreground">2</span>
                  <span>{ru ? 'Открой файл в загрузках телефона.' : 'Deschide fișierul din Descărcări.'}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-foreground">3</span>
                  <span>{ru ? 'Разреши установку из браузера и нажми «Установить».' : 'Permite instalarea din browser și apasă „Instalează”.'}</span>
                </li>
              </ol>
            </div>

            <div className="mt-8">
              <Button asChild size="lg" className="h-12 w-full text-base font-semibold">
                <a href="/Exgame.apk" download="Exgame.apk">
                  <Download className="h-5 w-5" />
                  {ru ? 'Скачать для Android (APK)' : 'Descarcă pentru Android (APK)'}
                </a>
              </Button>
            </div>
          </section>

          {/* Right: iPhone (Safari) */}
          <section className="flex flex-col justify-between rounded-2xl border border-border bg-card p-6 shadow-lg">
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/15 text-primary">
                  <Compass className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="font-display text-xl">iPhone (Safari)</h2>
                  <p className="text-sm text-muted-foreground">
                    {ru ? 'Добавить на экран «Домой»' : 'Adaugă pe ecranul principal'}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                <Button asChild size="lg" className="h-11 flex-1 font-semibold">
                  <a href={SAFARI_URL} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-4 w-4" />
                    {ru ? 'Открыть в Safari' : 'Deschide în Safari'}
                  </a>
                </Button>
                <Button type="button" variant="outline" size="lg" className="h-11 px-3.5" onClick={copyLink}>
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  <span>{copied ? (ru ? 'Скопировано' : 'Copiat') : (ru ? 'Копировать' : 'Copiază')}</span>
                </Button>
              </div>

              <p className="mt-2 break-all text-xs text-muted-foreground">{SAFARI_URL}</p>

              <ol className="mt-5 space-y-3">
                {iphoneSteps.map((step) => {
                  const Icon = step.icon;
                  return (
                    <li key={step.title} className="flex items-start gap-3 rounded-xl border border-border/60 bg-secondary/40 p-3">
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground">{step.title}</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{step.text}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>

            <div className="mt-5 flex items-center gap-3 rounded-xl border border-border/60 bg-background/60 p-3">
              <img src="/apple-touch-icon.png" alt="EX GAMING" width={40} height={40} className="h-10 w-10 rounded-xl object-cover" />
              <p className="text-xs text-muted-foreground">
                {ru
                  ? 'После добавления приложение открывается на весь экран прямо с рабочего стола iPhone.'
                  : 'După adăugare, aplicația se deschide pe tot ecranul direct de pe ecranul principal al iPhone-ului.'}
              </p>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}