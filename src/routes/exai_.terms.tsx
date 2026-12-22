import { createFileRoute } from '@tanstack/react-router';
import { LegalPage } from '@/components/exai/ExaiLegal';

/** Public and permanent: readable without an account, used as the EX AI link in Google's sign-in settings. */
export const Route = createFileRoute('/exai_/terms')({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: 'Termeni și condiții — EX AI' },
      { name: 'description', content: 'Regulile de folosire ale asistentului EX AI.' },
      { name: 'apple-mobile-web-app-title', content: 'EX AI' },
      { property: 'og:title', content: 'Termeni și condiții — EX AI' },
      { property: 'og:description', content: 'Regulile de folosire ale asistentului EX AI.' },
      { property: 'og:type', content: 'article' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: () => <LegalPage kind="terms" />,
});
