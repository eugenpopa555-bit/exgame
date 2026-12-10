import { createFileRoute } from "@tanstack/react-router";
import { KwSearchPage } from "@/components/exg/KwPages";

export const Route = createFileRoute("/kw-cauta")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Caută KW — EX GAMING" }, { name: "robots", content: "noindex" }] }),
  component: KwSearchPage,
});
