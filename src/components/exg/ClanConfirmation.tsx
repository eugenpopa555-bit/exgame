import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { myGameClan, requestMyGameClan } from "@/lib/guild.functions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

export function ClanConfirmation() {
  const { ready, userId, refresh } = useAuth();
  const { lang, t } = useI18n();
  const ru = lang === "ru";
  const load = useServerFn(myGameClan);
  const send = useServerFn(requestMyGameClan);
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof myGameClan>> | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<boolean | null>(null);
  useEffect(() => {
    if (!ready || !userId || sessionStorage.getItem("exg-confirm-clan") !== "yes") return;
    setOpen(true);
    void load().then(setResult).catch(() => toast.error(t("ffUnavailable")));
  }, [ready, userId, load, t]);
  const close = () => { sessionStorage.removeItem("exg-confirm-clan"); setOpen(false); window.dispatchEvent(new Event('exg-clan-confirmed')); };
  const clan = result?.clan;
  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value) close(); }}>
      <DialogContent className="max-w-[320px] rounded-2xl border-border p-5">
        <DialogTitle className="pr-5 text-base">{ru ? "Это твой клан?" : "Acesta este clanul tău?"}</DialogTitle>
        <DialogDescription className="text-xs">{done !== null
          ? done ? (ru ? "Заявка сохранена. Лидер получит её, когда зарегистрирует клан." : "Cererea este salvată. Liderul o primește când înregistrează clanul.") : (ru ? "Заявка отправлена лидеру." : "Cererea a fost trimisă liderului.")
          : clan ? (ru ? "Подтверди клан из Free Fire." : "Confirmă clanul din Free Fire.") : result?.status === "verified" ? (ru ? "В Free Fire у тебя нет клана." : "În Free Fire nu faci parte dintr-un clan.") : t("ffUnavailable")}</DialogDescription>
        {clan && <div className="space-y-2 text-center"><p className="break-all font-display text-lg text-primary">{clan.name}</p><p className="text-sm">Guild ID {clan.id}</p><p className="text-xs text-muted-foreground">{t("leader")} UID: {clan.captainId ?? "—"}</p><p className="text-xs text-muted-foreground">{clan.level != null && `${t("level")} ${clan.level}`}{clan.memberNum != null && ` · ${clan.memberNum}/${clan.capacity ?? "—"}`}</p></div>}
        {clan && done === null ? <div className="grid grid-cols-2 gap-2">
          <Button disabled={busy} className="h-auto whitespace-normal" onClick={async () => {
            setBusy(true);
            try {
              const r = await send({ data: { guildId: clan.id } });
              if (r.ok) { setDone(r.waitingLeader); await refresh(); }
              else toast.error(r.error === "clan_changed" ? (ru ? "Клан изменился. Проверь снова." : "Clanul s-a schimbat. Verifică din nou.") : t("ffUnavailable"));
            } catch { toast.error(t("error")); } finally { setBusy(false); }
          }}>{busy ? t("loading") : ru ? "Да, отправить заявку" : "Da, trimite cerere"}</Button>
          <Button variant="outline" onClick={close}>{ru ? "Нет" : "Nu"}</Button>
        </div> : <Button variant="outline" onClick={close}>{ru ? "Закрыть" : "Închide"}</Button>}
      </DialogContent>
    </Dialog>
  );
}