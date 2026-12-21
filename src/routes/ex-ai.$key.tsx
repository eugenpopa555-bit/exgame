import { lazy, Suspense } from 'react';
import { createFileRoute } from '@tanstack/react-router';

const GuestAi = lazy(() => import('@/components/exai/GuestAi').then((m) => ({ default: m.GuestAi })));

export const Route = createFileRoute('/ex-ai/$key')({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: 'EX AI' },
      { name: 'description', content: 'EX AI: scrie, vorbește cu vocea sau tradu o conversație, fără cont.' },
      { name: 'robots', content: 'noindex, nofollow' },
      { name: 'referrer', content: 'no-referrer' },
      { property: 'og:title', content: 'EX AI' },
      { property: 'og:description', content: 'EX AI: scrie, vorbește cu vocea sau tradu o conversație, fără cont.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: GuestAiPage,
});

function GuestAiPage() {
  const { key } = Route.useParams();
  return <Suspense fallback={<div className="exai" />}><GuestAi linkKey={key} /></Suspense>;
}
