import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Snowflake } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { listWheelWinners } from "@/lib/players.functions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StoredAvatar } from "./Img";
import { PrimeBadge } from "./PrimeBadge";
import { useFfProfile } from "./FfProfile";

/** Snowflake button opening the list of recent wheel winners; tapping a winner opens the shared profile. */
export function WheelWinners() {
  const { lang } = useI18n();
  const L = (r: string, u: string) => (lang === "ru" ? u : r);
  const [open, setOpen] = useState(false);
  const load = useServerFn(listWheelWinners);
  const profile = useFfProfile();
  const [picked, setPicked] = useState(false);
  const q = useQuery({ queryKey: ["wheel-winners"], enabled: open, queryFn: () => load() });
  return <>
    <Button variant="ghost" size="icon" className="text-secondary" aria-label={L("Câștigători", "Победители")} onClick={() => setOpen(true)}><Snowflake className="h-6 w-6" /></Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[80dvh] w-[min(92vw,360px)] overflow-y-auto">
        <DialogHeader><DialogTitle>{L("Câștigătorii roții", "Победители колеса")}</DialogTitle></DialogHeader>
        {q.isPending ? <p className="text-sm text-muted-foreground">{L("Se încarcă…", "Загрузка…")}</p>
          : q.isError ? <p className="text-sm text-destructive">{L("Nu s-a putut încărca.", "Не удалось загрузить.")}</p>
          : !q.data.winners.length ? <p className="text-sm text-muted-foreground">{L("Încă nu sunt câștigători.", "Пока нет победителей.")}</p>
          : <ul className="space-y-2">{q.data.winners.map((w, i) => { const p = w.player; return <li key={i} className="ff-search-result">
            <div className="ff-search-game-row">
              <Button variant="ghost" className="ff-search-profile h-auto justify-start whitespace-normal rounded-none" aria-label={p.nickname ?? p.uid ?? "EX"}
                onClick={() => { setPicked(true); profile.open({ userId: p.id, uid: p.uid, nickname: p.nickname, level: p.level, region: p.region, avatar: p.avatar, clanName: p.clanName, registered: true }); }}>
                <span className="ff-search-avatar"><StoredAvatar bucket="avatars" path={p.avatar} fallback={(p.nickname ?? "EX").slice(0, 2)} className="ff-search-avatar-image" /><PrimeBadge level={p.prime} className="ff-search-prime" /></span>
                <span className="ff-search-copy"><b className="ff-search-name">{p.nickname ?? "—"}</b>
                  <span className="ff-search-details"><span className="ff-search-clan">{p.clanName ?? "—"}</span><span className="ff-search-level">{L("Nv.", "Ур.")}{p.level ?? "—"}</span></span>
                </span>
              </Button>
            </div>
            <div className="ff-search-extras"><b className="text-gold">{w.diamonds} 💎</b><span className="text-muted-foreground">{new Date(w.spunAt).toLocaleDateString(lang === "ru" ? "ru-RU" : "ro-RO")}</span></div>
          </li>; })}</ul>}
      </DialogContent>
    </Dialog>
    {picked && profile.node}
  </>;
}
