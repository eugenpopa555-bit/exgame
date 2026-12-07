import { createFileRoute } from "@tanstack/react-router";
import { SocialStory } from "@/components/exg/SocialFeed";
export const Route = createFileRoute("/stiri/story/$id")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Story — EX GAMING" },
      { name: "description", content: "Story-uri disponibile 24 de ore în EX GAMING." },
      { property: "og:title", content: "Story — EX GAMING" },
      { property: "og:description", content: "Story-uri disponibile 24 de ore în EX GAMING." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Page,
});
function Page() {
  return <SocialStory id={Route.useParams().id} />;
}
