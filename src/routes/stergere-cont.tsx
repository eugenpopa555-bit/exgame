import { createFileRoute, Link, useHydrated, useRouter } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LangSwitch } from '@/components/exg/AppFrame';
import { useI18n } from '@/lib/i18n';
import { privacyContact, privacySections } from '@/lib/privacy-content';

export const Route = createFileRoute('/stergere-cont')({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: 'Solicită ștergerea contului — EX GAMING' },
    { name: 'description', content: 'Solicită ștergerea contului EX GAMING și a datelor asociate prin contactul public al administratorului.' },
    { property: 'og:title', content: 'Ștergerea contului EX GAMING' },
    { property: 'og:description', content: 'Instrucțiuni pentru cereri verificate de ștergere a contului și datelor EX GAMING.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary' },
  ] }),
  component: DeleteRequestPage,
});

function DeleteRequestPage() {
  const { lang, t } = useI18n();
  const router = useRouter();
  const hydrated = useHydrated();
  const ru = lang === 'ru';
  const subject = ru ? 'Удаление аккаунта EX GAMING' : 'Ștergere cont EX GAMING';
  const body = ru ? 'Здравствуйте, прошу удалить мой аккаунт EX GAMING и связанные данные.\nМой ID Free Fire: ' : 'Bună ziua, solicit ștergerea contului meu EX GAMING și a datelor asociate.\nID-ul meu Free Fire: ';
  return <main data-ready={hydrated} className="mx-auto max-w-3xl px-5 py-8 text-foreground">
    <header className="mb-10 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5"><div className="flex items-center gap-3"><Button size="icon" variant="outline" className="shrink-0 rounded-full" aria-label={t('back')} onClick={() => { if (router.history.canGoBack()) router.history.back(); else void router.navigate({ to: '/' }); }}><ArrowLeft /></Button><Link to="/" className="font-display text-xl text-primary">EX GAMING</Link></div><LangSwitch plain /></header>
    <h1 className="font-display text-3xl">{ru ? 'Удаление аккаунта' : 'Ștergerea contului'}</h1>
    <p className="mt-6 leading-7 text-muted-foreground">{privacySections[8]?.[lang].text}</p>
    <Button asChild className="mt-6"><a href={`mailto:${privacyContact}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}>{ru ? 'Отправить запрос по email' : 'Trimite cererea prin email'}</a></Button>
    <p className="mt-4 break-all text-sm text-muted-foreground">{privacyContact}</p>
    <p className="mt-8 leading-7 text-muted-foreground">{privacySections[7]?.[lang].text}</p>
    <Link className="mt-8 inline-block text-primary underline" to="/confidentialitate">{ru ? 'Политика конфиденциальности' : 'Politica de confidențialitate'}</Link>
  </main>;
}