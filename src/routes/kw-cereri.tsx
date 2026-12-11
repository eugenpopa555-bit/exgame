import { createFileRoute } from "@tanstack/react-router";
import { KwOpenPage } from "@/components/exg/KwPages";

export const Route = createFileRoute("/kw-cereri")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Cereri KW deschise — EX GAMING" }, { name: "robots", content: "noindex" }] }),
  component: KwOpenPage,
});
