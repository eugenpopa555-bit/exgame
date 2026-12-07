import { createFileRoute, Outlet, Navigate } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
export const Route = createFileRoute("/stiri")({
  staticData: { sitemap: "exclude-subtree" }, ssr: false, head: () => ({ meta: [{ title: 'EX GAMING — Comunitatea video' }, { name: 'description', content: 'Postări și povești ale jucătorilor EX GAMING.' }, { property: 'og:title', content: 'EX GAMING — Comunitatea video' }, { property: 'og:description', content: 'Postări și povești ale jucătorilor EX GAMING.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }), component: SocialGate });
function SocialGate() {
  const { ready, userId } = useAuth();
  if (!ready) return null;
  if (!userId) return <Navigate to="/auth" search={{ next: "/stiri" }} replace />;
  return <Outlet />;
}
