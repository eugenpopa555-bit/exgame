import { createFileRoute, Link } from '@tanstack/react-router';
import { useHydrated } from '@tanstack/react-router';
import { useI18n } from '@/lib/i18n';
import { privacyContact, privacySections, privacyUpdated } from '@/lib/privacy-content';
import { LangSwitch } from '@/components/exg/AppFrame';

export const Route = createFileRoute('/confidentialitate')({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: 'Politica de confidențialitate — EX GAMING' },
    { name: 'description', content: 'Datele contului, mesajele, notificările Android și Telegram, analiza vizitelor și drepturile tale în EX GAMING.' },
    { property: 'og:title', content: 'Politica de confidențialitate — EX GAMING' },
    { property: 'og:description', content: 'Cum sunt folosite datele tale în EX GAMING și cum poți solicita ștergerea contului.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary' },
  ] }),
  component: PrivacyPage,
});

function PrivacyPage() {
  const { lang } = useI18n();
  const hydrated = useHydrated();
  const ru = lang === 'ru';
  return <main data-ready={hydrated} className="mx-auto max-w-3xl px-5 py-8 text-foreground">
    <header className="mb-10 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
      <Link to="/" className="font-display text-xl text-primary">EX GAMING</Link><LangSwitch />
    </header>
    <h1 className="font-display text-3xl">{ru ? 'Политика конфиденциальности' : 'Politica de confidențialitate'}</h1>
    <p className="mb-8 mt-3 text-sm text-muted-foreground">{ru ? 'Обновлено: 14 ноября 2026' : `Actualizată: ${privacyUpdated}`}</p>
    <div className="space-y-8">{privacySections.map((section) => <section key={section.ro.title}>
      <h2 className="mb-3 text-xl font-semibold">{section[lang].title}</h2>
      <p className="text-base leading-7 text-muted-foreground">{section[lang].text}</p>
    </section>)}</div>
    <footer className="mt-10 flex flex-wrap gap-5 border-t border-border pt-6 text-sm">
      <Link to="/stergere-cont" className="text-primary underline">{ru ? 'Запросить удаление аккаунта' : 'Solicită ștergerea contului'}</Link>
      <a className="text-primary underline" href={`mailto:${privacyContact}`}>{privacyContact}</a>
      <a className="text-primary underline" href="https://lovable.dev/privacy">{ru ? 'Политика Lovable' : 'Politica Lovable'}</a>
    </footer>
  </main>;
}