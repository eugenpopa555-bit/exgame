import { createFileRoute } from "@tanstack/react-router";
import { SocialFullPost } from "@/components/exg/SocialFeed";
export const Route = createFileRoute("/stiri/postare/$id")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Postare — EX GAMING" },
      {
        name: "description",
        content: "Fotografii și video-uri publicate de comunitatea EX GAMING.",
      },
      { property: "og:title", content: "Postare — EX GAMING" },
      {
        property: "og:description",
        content: "Fotografii și video-uri publicate de comunitatea EX GAMING.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Page,
});
function Page() {
  return <SocialFullPost id={Route.useParams().id} />;
}
