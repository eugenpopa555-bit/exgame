import { createFileRoute, Navigate } from '@tanstack/react-router';
import { useAuth } from '@/lib/auth';
import { SensiPage } from '@/components/sensi/SensiPage';

export const Route = createFileRoute('/sensi')({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: 'EX GAMING — FF SENSI, setări de sensibilitate' },
    { name: 'description', content: 'Calculator de sensibilitate Free Fire cu detectarea automată a telefonului, recomandări după stilul de joc și profiluri salvate.' },
    { property: 'og:title', content: 'EX GAMING — FF SENSI, setări de sensibilitate' },
    { property: 'og:description', content: 'Detectează datele telefonului și primești sensibilitatea recomandată pentru stilul tău de joc.' },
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
