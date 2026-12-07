import { createFileRoute } from "@tanstack/react-router";
import { SocialComments } from "@/components/exg/SocialFeed";
export const Route = createFileRoute("/stiri/comentarii/$id")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Comentarii — EX GAMING" },
      { name: "description", content: "Comentariile comunității la postările EX GAMING." },
      { property: "og:title", content: "Comentarii — EX GAMING" },
      { property: "og:description", content: "Comentariile comunității la postările EX GAMING." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Page,
});
function Page() {
  return <SocialComments id={Route.useParams().id} />;
}
