import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

export function BackButton({ to = "/" }: { to?: "/" | "/gaming" }) {
  const { t } = useI18n();
  return (
    <Button asChild size="icon" variant="outline" className="winter-control winter-back shrink-0 rounded-full">
      <Link to={to} aria-label={t("back")}><ArrowLeft /></Link>
    </Button>
  );
}