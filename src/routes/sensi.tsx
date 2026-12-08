import { createFileRoute, Navigate } from '@tanstack/react-router';
import { useAuth } from '@/lib/auth';
import { SensiPage } from '@/components/sensi/SensiPage';

export const Route = createFileRoute('/sensi')({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: 'EX GAMING — FF SENSI, setări de sensibilitate' },
    { name: 'description', content: 'Calculator de sensibilitate Free Fire după telefon și stil de joc, cu calibrare, simulator HUD și profiluri salvate.' },
    { property: 'og:title', content: 'EX GAMING — FF SENSI, setări de sensibilitate' },
    { property: 'og:description', content: 'Sensibilitate recomandată pentru telefonul tău, calibrare pas cu pas și simulator HUD.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
    { name: 'robots', content: 'noindex' },
  ] }),
  component: SensiGate,
});

function SensiGate() {
  const { ready, userId } = useAuth();
  if (!ready) return null;
  if (!userId) return <Navigate to="/auth" search={{ next: '/sensi' }} replace />;
  return <SensiPage userId={userId} />;
}
