import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

export function BackButton() {
  const { t } = useI18n();
  return (
    <Button asChild size="icon" variant="outline" className="shrink-0 border-secondary/50">
      <Link to="/" aria-label={t("back")}><ArrowLeft /></Link>
    </Button>
  );
}