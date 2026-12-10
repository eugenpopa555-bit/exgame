import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

export function BackButton({ to = "/", onBack }: { to?: "/" | "/gaming"; onBack?: (() => void) | undefined }) {
  const { t } = useI18n();
  if (onBack) return <Button size="icon" variant="outline" className="soft-icon shrink-0" aria-label={t("back")} onClick={onBack}><ArrowLeft /></Button>;
  return (
    <Button asChild size="icon" variant="outline" className="soft-icon shrink-0">
      <Link to={to} aria-label={t("back")}><ArrowLeft /></Link>
    </Button>
  );
}