import { createFileRoute, Navigate } from '@tanstack/react-router';
import { useAuth } from '@/lib/auth';
import { TicketExchange } from '@/components/exg/TicketExchange';

export const Route = createFileRoute('/cartonase')({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: 'EX GAMING — Cartonașe, schimb în diamante' },
    { name: 'description', content: 'Strânge cartonașe din cubul zilnic și schimbă-le în diamante: 10 cartonașe = 5 diamante în portofel.' },
    { property: 'og:title', content: 'EX GAMING — Cartonașe, schimb în diamante' },
    { property: 'og:description', content: 'Cubul zilnic îți dă cartonașe, iar tu le schimbi în diamante pentru portofel.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
    { name: 'robots', content: 'noindex' },
  ] }),
  component: TicketsGate,
});

function TicketsGate() {
  const { ready, userId } = useAuth();
  if (!ready) return null;
  if (!userId) return <Navigate to="/auth" search={{ next: '/cartonase' }} replace />;
  return <TicketExchange userId={userId} />;
}
