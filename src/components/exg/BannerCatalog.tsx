import { useState } from "react";
import { Check, LoaderCircle, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { bannerCatalog } from "@/lib/banner-catalog";
import { useI18n } from "@/lib/i18n";

export function BannerCatalog({ open, onOpenChange, current, onEquip, onConfirmed }: {
  open: boolean; onOpenChange: (open: boolean) => void; current: string | null | undefined;
  onEquip: (path: string | null) => Promise<void>;
  onConfirmed?: () => void;
}) {
  const { lang, t } = useI18n();
  const ru = lang === "ru";
  const [saving, setSaving] = useState<string | null>(null);
  const pick = async (path: string | null) => {
    if (saving) return;
    if (path === (current ?? null)) { onConfirmed?.(); onOpenChange(false); return; }
    setSaving(path ?? "none");
    try { await onEquip(path); onConfirmed?.(); onOpenChange(false); toast.success(t("saved")); }
    catch { toast.error(t("error")); }
    finally { setSaving(null); }
  };
  return <Dialog open={open} onOpenChange={(next) => { if (!saving) onOpenChange(next); }}>
    <DialogContent aria-describedby={undefined} className="flex max-h-[85dvh] w-[calc(100%-2rem)] max-w-80 flex-col gap-3 rounded-lg p-4">
      <DialogTitle className="pr-6 text-base">{ru ? "Фоны профиля" : "Fundaluri profil"}</DialogTitle>
      <div className="min-h-0 overflow-y-auto overscroll-contain" aria-busy={!!saving}>
        <div className="grid grid-cols-2 gap-2 p-1">
          <Button variant="outline" type="button" disabled={!!saving} aria-pressed={!current} onClick={() => pick(null)}
            className={`aspect-[15/4] h-auto w-full min-w-0 rounded-md p-0 text-xs ${!current ? "border-primary ring-2 ring-primary" : ""}`}>
            <X className="h-4 w-4" />{ru ? "Без фона" : "Fără fundal"}
          </Button>
          {bannerCatalog.map((b, i) => <Button key={b.path} variant="outline" type="button" disabled={!!saving} aria-label={`${ru ? "Фон" : "Fundal"} ${i + 1}`} aria-pressed={current === b.path}
            className={`relative aspect-[15/4] h-auto w-full min-w-0 overflow-hidden rounded-md p-0 ${current === b.path ? "border-primary ring-2 ring-primary" : "border-border"}`}
            onClick={() => pick(b.path)}>
            <img src={b.url} alt="" loading={i < 12 ? "eager" : "lazy"} className="h-full w-full object-cover" />
            {current === b.path && <span className="absolute bottom-0 right-0 bg-primary p-0.5 text-primary-foreground"><Check className="h-3 w-3" /></span>}
            {saving === b.path && <span className="absolute inset-0 grid place-items-center bg-background/70 text-primary"><LoaderCircle className="h-5 w-5 animate-spin motion-reduce:animate-none" /></span>}
          </Button>)}
        </div>
      </div>
    </DialogContent>
  </Dialog>;
}
