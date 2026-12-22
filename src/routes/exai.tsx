import { lazy, Suspense } from 'react';
import { createFileRoute } from '@tanstack/react-router';

const AccountAi = lazy(() => import('@/components/exai/AccountAi').then((m) => ({ default: m.AccountAi })));

/** EX AI with its own Google accounts, apart from the game; this is the page the separate EX AI app shows. */
export const Route = createFileRoute('/exai')({
  staticData: { sitemap: false },
  validateSearch: (search: Record<string, unknown>): { e?: string } => {
    const reason = search['e'];
    return typeof reason === 'string' && /^[a-z]{1,12}$/.test(reason) ? { e: reason } : {};
  },
  head: () => ({
    meta: [
      { title: 'EX AI' },
      { name: 'description', content: 'EX AI: scrie, vorbește cu vocea sau tradu o conversație, cu contul tău Google.' },
      { name: 'robots', content: 'noindex, nofollow' },
      { name: 'referrer', content: 'no-referrer' },
      { property: 'og:title', content: 'EX AI' },
      { property: 'og:description', content: 'EX AI: scrie, vorbește cu vocea sau tradu o conversație, cu contul tău Google.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: AccountAiPage,
});

function AccountAiPage() {
  const { e } = Route.useSearch();
  return <Suspense fallback={<div className="exai" />}><AccountAi {...(e ? { problem: e } : {})} /></Suspense>;
}
