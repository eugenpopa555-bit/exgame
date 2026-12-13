import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { footballCard, footballCardPath } from "@/lib/football-cards";
import { Check, ImagePlus, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { avatarCatalog } from "@/lib/avatar-catalog";
import { defaultAvatarUrl } from "@/lib/default-avatars";
import { useI18n } from "@/lib/i18n";

const portraits = [
  { path: "default-avatar:female", url: defaultAvatarUrl("default-avatar:female") ?? "" },
  { path: "default-avatar:male", url: defaultAvatarUrl("default-avatar:male") ?? "" },
  ...avatarCatalog,
];

export function AvatarCatalog({ open, onOpenChange, current, onEquip, onUpload, onConfirmed }: {
  open: boolean; onOpenChange: (open: boolean) => void; current: string | null | undefined;
  onEquip: (path: string) => Promise<void>; onUpload: () => void;
  onConfirmed?: () => void;
}) {
  const { lang, t } = useI18n();
  const ru = lang === "ru";
  const [saving, setSaving] = useState<string | null>(null);
  // Footballer portraits the player received from the entry box come first; the database refuses any that are not owned.
  const [owned, setOwned] = useState<{ card: string }[]>([]);
  useEffect(() => {
    if (!open) return;
    let live = true;
    void (async () => { try { const { data } = await supabase.from("entry_spin_cards").select("card").order("created_at", { ascending: false }); if (live && data) setOwned(data); } catch { /* The standard catalog stays available. */ } })();
    return () => { live = false; };
  }, [open]);
  const cards = owned.flatMap((row) => { const card = footballCard(row.card); return card ? [{ path: footballCardPath(card.id), url: card.url }] : []; });
  const list = [...cards, ...portraits];
  return <Dialog open={open} onOpenChange={(next) => { if (!saving) onOpenChange(next); }}>
    <DialogContent aria-describedby={undefined} className="flex max-h-[85dvh] w-[calc(100%-2rem)] max-w-80 flex-col gap-3 rounded-lg p-4">
      <DialogTitle className="pr-6 text-base">{ru ? "Аватары" : "Avatare"}</DialogTitle>
      <div className="min-h-0 overflow-y-auto overscroll-contain" aria-busy={!!saving}>
        <div className="grid grid-cols-4 gap-2 p-1">
          {list.map((avatar, i) => <Button key={avatar.path} variant="outline" type="button" disabled={!!saving} aria-label={`${ru ? "Аватар" : "Avatar"} ${i + 1}`} aria-pressed={current === avatar.path}
            className={`relative aspect-square h-auto w-full min-w-0 overflow-hidden rounded-md p-0 ${current === avatar.path ? "border-primary ring-2 ring-primary" : "border-border"}`}
            onClick={async () => {
              if (saving) return;
              if (avatar.path === current) { onConfirmed?.(); onOpenChange(false); return; }
              setSaving(avatar.path);
              try { await onEquip(avatar.path); onConfirmed?.(); onOpenChange(false); toast.success(t("saved")); }
              catch { toast.error(t("error")); }
              finally { setSaving(null); }
            }}>
            <img src={avatar.url} alt="" loading={i < 20 ? "eager" : "lazy"} className="h-full w-full object-cover" />
            {current === avatar.path && <span className="absolute bottom-0 right-0 bg-primary p-0.5 text-primary-foreground"><Check className="h-3 w-3" /></span>}
            {saving === avatar.path && <span className="absolute inset-0 grid place-items-center bg-background/70 text-primary"><LoaderCircle className="h-5 w-5 animate-spin motion-reduce:animate-none" /></span>}
          </Button>)}
        </div>
      </div>
      <Button variant="outline" disabled={!!saving} onClick={() => { onOpenChange(false); onUpload(); }}><ImagePlus />{ru ? "Фото с телефона" : "Poză din telefon"}</Button>
    </DialogContent>
  </Dialog>;
}