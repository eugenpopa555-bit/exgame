import { createFileRoute } from '@tanstack/react-router';
import { GuestTranslate } from '@/components/exai/GuestTranslate';
import { normalizeRoomCode } from '@/lib/translate-room';

// exgame.app/cod: the short address where a person types the conversation code they were given.
export const Route = createFileRoute('/cod')({
  staticData: { sitemap: false },
  validateSearch: (search: Record<string, unknown>): { c?: string } => {
    const code = normalizeRoomCode(search['c']);
    return code ? { c: code } : {};
  },
  head: () => ({
    meta: [
      { title: 'Traducător EX AI — intră cu cod' },
      { name: 'description', content: 'Scrie codul primit și vorbește prin traducătorul EX AI, fiecare în limba lui, cu căștile lui.' },
      { name: 'robots', content: 'noindex, nofollow' },
      { name: 'referrer', content: 'no-referrer' },
      { property: 'og:title', content: 'Traducător EX AI — intră cu cod' },
      { property: 'og:description', content: 'Scrie codul primit și vorbește prin traducătorul EX AI, fiecare în limba lui.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: JoinByCodePage,
});

function JoinByCodePage() {
  const { c } = Route.useSearch();
  return <GuestTranslate key="cod" linkKey={null} {...(c ? { joinCode: c } : {})} />;
}
