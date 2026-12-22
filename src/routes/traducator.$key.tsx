import { createFileRoute } from '@tanstack/react-router';
import { GuestTranslate } from '@/components/exai/GuestTranslate';
import { normalizeRoomCode } from '@/lib/translate-room';

export const Route = createFileRoute('/traducator/$key')({
  staticData: { sitemap: false },
  // Shared links now use exgame.app/cod; /traducator/cod stays for older links and the separate Android app.
  validateSearch: (search: Record<string, unknown>): { c?: string } => {
    const code = normalizeRoomCode(search['c']);
    return code ? { c: code } : {};
  },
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
  const { c } = Route.useSearch();
  // "cod" is the page where a person enters with a code instead of the link key.
  if (key === 'cod') return <GuestTranslate key="cod" linkKey={null} {...(c ? { joinCode: c } : {})} />;
  return <GuestTranslate key={key} linkKey={key} />;
}
