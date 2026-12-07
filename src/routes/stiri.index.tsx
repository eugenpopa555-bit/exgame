import { createFileRoute } from "@tanstack/react-router";
import { SocialFeed } from "@/components/exg/SocialFeed";
export const Route = createFileRoute("/stiri/")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Știri — EX GAMING" },
      { name: "description", content: "Story-uri și postări din comunitatea EX GAMING." },
      { property: "og:title", content: "Știri — EX GAMING" },
      { property: "og:description", content: "Story-uri și postări din comunitatea EX GAMING." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SocialFeed,
});
