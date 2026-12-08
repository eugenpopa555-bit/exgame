import { createFileRoute, Link } from '@tanstack/react-router';
import { useHydrated } from '@tanstack/react-router';
import { useI18n } from '@/lib/i18n';
import { privacyContact } from '@/lib/privacy-content';
import { termsSections, termsUpdated } from '@/lib/terms-content';
import { LangSwitch } from '@/components/exg/AppFrame';

export const Route = createFileRoute('/termeni')({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: 'Termeni de utilizare și securitate — EX GAMING' },
    { name: 'description', content: 'Regulile de utilizare EX GAMING: cont și securitate, instalare sigură, comportament, jocuri și premii.' },
    { property: 'og:title', content: 'Termeni de utilizare și securitate — EX GAMING' },
    { property: 'og:description', content: 'Regulile de utilizare și securitate ale comunității EX GAMING.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary' },
  ] }),
  component: TermsPage,
});

function TermsPage() {
  const { lang } = useI18n();
  const hydrated = useHydrated();
  const ru = lang === 'ru';
  return <main data-ready={hydrated} className="mx-auto max-w-3xl px-5 py-8 text-foreground">
    <header className="mb-10 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
      <Link to="/" className="font-display text-xl text-primary">EX GAMING</Link><LangSwitch />
    </header>
    <h1 className="font-display text-3xl">{ru ? 'Условия использования и безопасности' : 'Termeni de utilizare și securitate'}</h1>
    <p className="mb-8 mt-3 text-sm text-muted-foreground">{ru ? `Обновлено: ${termsUpdated.ru}` : `Actualizat: ${termsUpdated.ro}`}</p>
    <div className="space-y-8">{termsSections.map((section) => <section key={section.ro.title}>
      <h2 className="mb-3 text-xl font-semibold">{section[lang].title}</h2>
      <p className="text-base leading-7 text-muted-foreground">{section[lang].text}</p>
    </section>)}</div>
    <footer className="mt-10 flex flex-wrap gap-5 border-t border-border pt-6 text-sm">
      <Link to="/confidentialitate" className="text-primary underline">{ru ? 'Политика конфиденциальности' : 'Politica de confidențialitate'}</Link>
      <a className="text-primary underline" href={`mailto:${privacyContact}`}>{privacyContact}</a>
    </footer>
  </main>;
}
