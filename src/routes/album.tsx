import { createFileRoute, Navigate } from '@tanstack/react-router';
import { useAuth } from '@/lib/auth';
import { CardAlbumPage } from '@/components/exg/CardAlbum';

export const Route = createFileRoute('/album')({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: 'EX GAMING — Albumul de cărți' },
    { name: 'description', content: 'Deschide zilnic cufărul cu cheie, strânge cele 12 cărți de colecție și ia premiile pentru seturile complete.' },
    { property: 'og:title', content: 'EX GAMING — Albumul de cărți' },
    { property: 'og:description', content: 'Cufăr zilnic, 12 cărți de colecție și premii pentru seturi complete.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
    { name: 'robots', content: 'noindex' },
  ] }),
  component: AlbumGate,
});

function AlbumGate() {
  const { ready, userId } = useAuth();
  if (!ready) return null;
  if (!userId) return <Navigate to="/auth" search={{ next: '/album' }} replace />;
  return <CardAlbumPage />;
}
