import { createFileRoute } from '@tanstack/react-router';
import { Toaster } from '@/components/ui/sonner';
import { SupportChat } from '@/components/exg/SupportChat';

export const Route = createFileRoute('/suport')({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: 'Suport EX GAMING · Recuperare cont' },
      { name: 'description', content: 'Vorbește cu asistentul EX GAMING sau cu un om din echipă și recuperează-ți contul cu un cod de un minut.' },
      { property: 'og:title', content: 'Suport EX GAMING · Recuperare cont' },
      { property: 'og:description', content: 'Vorbește cu asistentul EX GAMING sau cu un om din echipă și recuperează-ți contul.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: SupportPage,
});

function SupportPage() {
  return <><SupportChat /><Toaster position="top-center" /></>;
}
