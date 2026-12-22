import { createFileRoute } from '@tanstack/react-router';
import { LegalPage } from '@/components/exai/ExaiLegal';

/** Public and permanent: readable without an account, used as the EX AI link in Google's sign-in settings. */
export const Route = createFileRoute('/exai_/privacy')({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: 'Politica de confidențialitate — EX AI' },
      { name: 'description', content: 'Ce date folosește EX AI, cum sunt păstrate și cum le poți șterge.' },
      { name: 'apple-mobile-web-app-title', content: 'EX AI' },
      { property: 'og:title', content: 'Politica de confidențialitate — EX AI' },
      { property: 'og:description', content: 'Ce date folosește EX AI, cum sunt păstrate și cum le poți șterge.' },
      { property: 'og:type', content: 'article' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: () => <LegalPage kind="privacy" />,
});
