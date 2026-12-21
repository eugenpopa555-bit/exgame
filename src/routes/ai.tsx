import { lazy, Suspense } from 'react';
import { createFileRoute, Navigate, Outlet, useParams, useRouterState } from '@tanstack/react-router';
import { useAuth } from '@/lib/auth';
import { isUuid } from '@/lib/ex-ai';
import { shortAiPath } from '@/lib/guest-translate';
import { GuestAiShort } from '@/components/exai/GuestAiShort';

const ExAiPage = lazy(() => import('@/components/exai/ExAiPage').then((m) => ({ default: m.ExAiPage })));

export const Route = createFileRoute('/ai')({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: 'EX AI — asistentul EX GAMING' },
    { name: 'description', content: 'Vorbește cu EX AI: întreabă orice, trimite poze pentru analiză și creează imagini direct în chat.' },
    { property: 'og:title', content: 'EX AI — asistentul EX GAMING' },
    { property: 'og:description', content: 'Întreabă orice, analizează poze și creează imagini direct în chat.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
    { name: 'robots', content: 'noindex' },
  ] }),
  component: ExAiGate,
});

/** One chat screen for both /ai and /ai/:threadId, so opening a new conversation never restarts an answer in progress. */
function ExAiGate() {
  const { ready, userId } = useAuth();
  const { threadId } = useParams({ strict: false });
  const short = useRouterState({ select: (state) => shortAiPath(state.location.pathname) });
  if (!ready) return null;
  const signIn = <Navigate to="/auth" search={{ next: '/ai' }} replace />;
  // Without an account, exgame.app/AI opens the account-free EX AI page while the owner keeps it on.
  if (!userId) return short ? <GuestAiShort fallback={signIn} /> : signIn;
  return <>
    <Suspense fallback={<div className="exai" />}><ExAiPage userId={userId} threadId={isUuid(threadId) ? threadId : null} /></Suspense>
    <Outlet />
  </>;
}
