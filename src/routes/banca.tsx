import { createFileRoute, Navigate } from '@tanstack/react-router';
import { useAuth } from '@/lib/auth';
import { CoinBankPage } from '@/components/exg/CoinBank';

export const Route = createFileRoute('/banca')({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: 'EX GAMING — Banca de monede' },
    { name: 'description', content: 'Banca ta de monede F: strânge monede la antrenamentul zilnic și joacă șașki 1 la 1 pe ele.' },
    { property: 'og:title', content: 'EX GAMING — Banca de monede' },
    { property: 'og:description', content: 'Monedele prinse la antrenament cad în bancă și se joacă la șașki 1 la 1.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
    { name: 'robots', content: 'noindex' },
  ] }),
  component: BankGate,
});

function BankGate() {
  const { ready, userId } = useAuth();
  if (!ready) return null;
  if (!userId) return <Navigate to="/auth" search={{ next: '/banca' }} replace />;
  return <CoinBankPage />;
}
