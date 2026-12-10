import { createFileRoute } from "@tanstack/react-router";
import { KwRequestPage } from "@/components/exg/KwPages";

export const Route = createFileRoute("/kw-cerere")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Cerere KW — EX GAMING" }, { name: "robots", content: "noindex" }] }),
  component: KwRequestPage,
});
