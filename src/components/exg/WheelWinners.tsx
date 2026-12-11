import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useWheelWinners } from "@/hooks/use-wheel-winners";
import { Snowflake, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Dialog, DialogPortal, DialogOverlay, DialogTitle } from "@/components/ui/dialog";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/lib/auth";
import { gamingGuideKey, gamingGuidePreference, needsGamingGuide } from "@/lib/gaming-guide";
import { StoredAvatar } from "./Img";
import { PrimeBadge } from "./PrimeBadge";
import { useFfProfile } from "./FfProfile";
import { PrizeWallet } from './PrizeWallet';
import { ReadFailure } from './ReadFailure';

/** Snowflake button opening the list of recent wheel winners; tapping a winner opens the shared profile. */
export function WheelWinners({ guided = false }: { guided?: boolean }) {
  const { lang } = useI18n();
  const L = (r: string, u: string) => (lang === "ru" ? u : r);
  const [open, setOpen] = useState(false);
  const profile = useFfProfile();
  const [picked, setPicked] = useState(false);
  const { userId } = useAuth();
  const [skip, setSkip] = useState(false);
  const [ready, setReady] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [guideStep, setGuideStep] = useState<"preference" | "close">("preference");
  const trigger = useRef<HTMLButtonElement>(null);
  const spotlight = useRef<HTMLButtonElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const guideActive = ready && needsGamingGuide(guided, skip, completed);
  const promptOpen = guideActive && !open;
  useEffect(() => {
    setCompleted(false);
    try {
      const saved = userId ? localStorage.getItem(gamingGuideKey(userId)) : null;
      setSkip(saved === "1");
      setRepeat(saved === "0");
    } catch { setSkip(false); setRepeat(false); }
    setGuideStep("preference");
    setReady(true);
  }, [userId]);
  useEffect(() => {
    if (!promptOpen) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const measure = () => { const rect = trigger.current?.getBoundingClientRect(); if (rect) setPosition({ top: rect.top, left: rect.left }); };
    measure();
    window.addEventListener("resize", measure);
    const keepFocus = (e: FocusEvent) => { const target = spotlight.current ?? trigger.current; if (e.target !== target && !target?.contains(e.target as Node)) target?.focus(); };
    document.addEventListener("focusin", keepFocus);
    return () => { document.body.style.overflow = original; document.removeEventListener("focusin", keepFocus); window.removeEventListener("resize", measure); };
  }, [promptOpen]);
  useEffect(() => { if (promptOpen && position) spotlight.current?.focus(); }, [promptOpen, position]);
  useEffect(() => {
    if (!open) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = original; };
  }, [open]);
  const savePreference = (value: boolean) => {
    if (userId) { try { localStorage.setItem(gamingGuideKey(userId), gamingGuidePreference(value)); } catch { /* Preference still applies this visit. */ } }
  };
  const closeList = () => { savePreference(repeat); setSkip(!repeat); setOpen(false); setCompleted(true); trigger.current?.focus(); };
  const changeRepeat = (value: boolean) => { setRepeat(value); savePreference(value); };
  const { q, unseen, markSeen } = useWheelWinners();
  const openList = () => { setOpen(true); markSeen(); void q.refetch(); };
  return <>
    <span className={`relative shrink-0 ${promptOpen ? "gaming-guide-target" : ""}`}>
      <Button ref={trigger} variant="ghost" size="icon" aria-hidden={promptOpen && !!position ? true : undefined} tabIndex={promptOpen ? -1 : undefined} className="relative text-secondary" aria-label={L("Câștigători", "Победители")} onClick={openList}><Snowflake className="h-6 w-6" />{unseen > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-[11px] font-bold leading-none text-destructive-foreground">{unseen > 9 ? "9+" : unseen}</span>}</Button>
    </span>
    {promptOpen && createPortal(<><div className="gaming-guide-shade fixed inset-0 z-50" aria-hidden="true" onPointerDown={(e) => { e.preventDefault(); spotlight.current?.focus(); }} onClick={openList} />{position && <span className="fixed z-[55]" style={position}>
      <Button ref={spotlight} variant="ghost" size="icon" className="gaming-guide-pulse bg-background text-secondary" aria-label={L("Câștigători", "Победители")} onClick={openList}><Snowflake className="h-6 w-6" />{unseen > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-[11px] font-bold text-destructive-foreground">{unseen > 9 ? "9+" : unseen}</span>}</Button>
    </span>}<div className="gaming-guide-center pointer-events-none fixed z-[55] text-center text-secondary" role="status"><b>{L("Apasă pe fulg sau oriunde pe ecran pentru a vedea câștigătorii", "Нажми на снежинку или в любом месте экрана, чтобы увидеть победителей")}</b></div></>, document.body)}
    <Dialog open={open} onOpenChange={(value) => { if (value) openList(); else if (!guideActive) closeList(); }}>
      <DialogPortal><DialogOverlay />
      <DialogPrimitive.Content aria-describedby={undefined} className="gaming-winners-screen fixed inset-0 z-50 flex flex-col bg-background text-foreground"
        onEscapeKeyDown={(e) => { if (guideActive) e.preventDefault(); }} onPointerDownOutside={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => { e.preventDefault(); trigger.current?.focus(); }}>
        <header className="relative flex shrink-0 items-center gap-3 border-b border-border px-4 py-3">
          <Snowflake className="h-6 w-6 shrink-0 text-secondary" />
          <DialogTitle className="min-w-0 flex-1 font-display text-lg">{L("Câștigătorii Gaming", "Победители Gaming")}</DialogTitle>
          <Button variant="ghost" size="icon" disabled={guideActive && guideStep === "preference"} aria-label={L("Închide câștigătorii", "Закрыть победителей")} onClick={closeList} className={guideActive && guideStep === "close" ? "gaming-guide-pulse relative z-[60] shrink-0 bg-background text-secondary" : "shrink-0"}><X /></Button>
        </header>
        {guideActive && <>
          <div className="gaming-guide-shade fixed inset-0 z-[55]" aria-hidden="true" onPointerDown={(e) => e.preventDefault()} onClick={guideStep === "close" ? closeList : undefined} />
          <div className={`gaming-guide-center fixed z-[60] text-center text-secondary ${guideStep === "close" ? "pointer-events-none" : ""}`} role={guideStep === "close" ? "status" : undefined}>
            {guideStep === "preference" ? <div className="space-y-5">
              <p className="font-display text-lg">{L("Vrei să mai apară acest ghid data viitoare?", "Показывать этот гид в следующий раз?")}</p>
              <div className="flex items-center justify-center gap-3"><label htmlFor="gaming-repeat-guide" className="text-sm">{L("Arată ghidul data viitoare", "Показывать гид снова")}</label><Switch id="gaming-repeat-guide" checked={repeat} onCheckedChange={changeRepeat} /></div>
              <Button onClick={() => { savePreference(repeat); setGuideStep("close"); }}>{L("Continuă", "Продолжить")}</Button>
            </div> : <b>{L("Apasă X sau oriunde pe ecran pentru a închide și a intra în jocuri", "Нажми X или в любом месте экрана, чтобы закрыть и перейти к играм")}</b>}
          </div>
        </>}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5"><div className="mx-auto max-w-2xl">
        {q.isError && <ReadFailure busy={q.isFetching} onRetry={() => q.refetch()}/>}
        {q.isPending ? <p className="text-sm text-muted-foreground">{L("Se încarcă…", "Загрузка…")}</p>
          : !q.data ? null
          : !q.data.winners.length && !q.isError ? <p className="text-sm text-muted-foreground">{L("Încă nu sunt câștigători.", "Пока нет победителей.")}</p>
          : <ul className="space-y-3">{q.data.winners.map((w) => { const p = w.player; return <li key={w.id} className="ff-search-result">
            <div className="ff-search-game-row">
              <Button variant="ghost" className="ff-search-profile h-auto justify-start whitespace-normal rounded-none" aria-label={p.nickname ?? p.uid ?? "EX"}
                onClick={() => { closeList(); setPicked(true); profile.open({ userId: p.id, uid: p.uid, nickname: p.nickname, level: p.level, region: p.region, avatar: p.avatar, clanName: p.clanName, registered: true }); }}>
                <span className="ff-search-avatar"><StoredAvatar bucket="avatars" path={p.avatar} fallback={(p.nickname ?? "EX").slice(0, 2)} className="ff-search-avatar-image" /><PrimeBadge level={p.prime} className="ff-search-prime" /></span>
                <span className="ff-search-copy"><b className="ff-search-name">{p.nickname ?? "—"}</b>
                  <span className="ff-search-details"><span className="ff-search-clan">{p.clanName ?? "—"}</span><span className="ff-search-level">{L("Nv.", "Ур.")}{p.level ?? "—"}</span></span>
                </span>
              </Button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-2 text-sm"><span className="text-secondary">{w.game === "wheel" ? L("Roata norocului", "Колесо удачи") : w.game === "demo-race" ? "EX VERSUS · DEMO" : w.game === "ex-runner" ? "EX RUNNER" : w.game === "ex-jump" ? "EX FLAME JUMP" : w.game === "ex-dash" ? "EX PENGUIN DASH" : w.game === "ex-swing" ? "EX DRAGON SWING" : w.game === "ex-puzzle" ? "EX PUZZLE" : "EX DIAMOND RACING"}</span><b className="text-gold">{w.diamonds > 0 ? `${w.diamonds} 💎` : L("🏆 Victorie DEMO", "🏆 Победа DEMO")}</b></div>
            {w.opponents.length > 0 && <p className="break-words px-3 pb-2 text-sm text-muted-foreground">VS · {w.opponents.join(" · ")}</p>}
            <p className="px-3 pb-2 text-xs text-muted-foreground">{new Date(w.spunAt).toLocaleString(lang === "ru" ? "ru-RU" : "ro-RO")}</p>
          </li>; })}</ul>}
        <div className="mt-5 border-t border-border pt-3" onClick={closeList}><PrizeWallet label /></div>
        </div></div>
        {!guideActive && <footer className="gaming-winners-footer flex shrink-0 items-center justify-between gap-4 border-t border-border bg-card px-4 py-4">
          <label htmlFor="gaming-repeat-guide" className="text-sm">{L("Arată ghidul data viitoare", "Показывать гид снова")}</label>
          <Switch id="gaming-repeat-guide" checked={repeat} onCheckedChange={changeRepeat} />
        </footer>}
      </DialogPrimitive.Content></DialogPortal>
    </Dialog>
    {picked && profile.node}
  </>;
}
