import { createFileRoute } from '@tanstack/react-router';
import { GuestTranslate } from '@/components/exai/GuestTranslate';

export const Route = createFileRoute('/traducator/$key')({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: 'Traducător EX AI' },
      { name: 'description', content: 'Traducător vocal EX AI: fiecare ascultă în căști, în limba lui.' },
      { name: 'robots', content: 'noindex, nofollow' },
      { name: 'referrer', content: 'no-referrer' },
      { property: 'og:title', content: 'Traducător EX AI' },
      { property: 'og:description', content: 'Traducător vocal EX AI: fiecare ascultă în căști, în limba lui.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: GuestTranslatePage,
});

function GuestTranslatePage() {
  const { key } = Route.useParams();
  return <GuestTranslate linkKey={key} />;
}
