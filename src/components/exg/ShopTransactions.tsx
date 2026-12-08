import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Snowflake, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Dialog, DialogPortal, DialogOverlay, DialogTitle } from "@/components/ui/dialog";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/lib/auth";
import { gamingGuideKey, gamingGuidePreference, needsGamingGuide } from "@/lib/gaming-guide";
import { PurchaseHistory } from "./PurchaseHistory";

/** Shop-only guidance over the existing caller-owned purchase history. */
export function ShopTransactions() {
  const { lang } = useI18n();
  const L = (r: string, u: string) => (lang === "ru" ? u : r);
  const [open, setOpen] = useState(false);
  const { userId } = useAuth();
  const [skip, setSkip] = useState(false);
  const [ready, setReady] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [guideStep, setGuideStep] = useState<"preference" | "close">("preference");
  const trigger = useRef<HTMLButtonElement>(null);
  const spotlight = useRef<HTMLButtonElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const guideActive = ready && needsGamingGuide(!!userId, skip, completed);
  const promptOpen = guideActive && !open;
  useEffect(() => {
    setCompleted(false);
    try {
      const saved = userId ? localStorage.getItem(gamingGuideKey(userId, "shop")) : null;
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
    if (userId) { try { localStorage.setItem(gamingGuideKey(userId, "shop"), gamingGuidePreference(value)); } catch { /* Preference still applies this visit. */ } }
  };
  const closeList = () => { savePreference(repeat); setSkip(!repeat); setOpen(false); setCompleted(true); trigger.current?.focus(); };
  const changeRepeat = (value: boolean) => { setRepeat(value); savePreference(value); };
  const openList = () => { setOpen(true); };
  return <>
    <span className={`relative shrink-0 ${promptOpen ? "gaming-guide-target" : ""}`}>
      <Button ref={trigger} variant="ghost" size="icon" aria-hidden={promptOpen && !!position ? true : undefined} tabIndex={promptOpen ? -1 : undefined} className="relative text-secondary" aria-label={L("Tranzacții recente", "Недавние транзакции")} onClick={openList}><Snowflake className="h-6 w-6" /></Button>
    </span>
    {promptOpen && createPortal(<><div className="gaming-guide-shade fixed inset-0 z-50" aria-hidden="true" onPointerDown={(e) => { e.preventDefault(); spotlight.current?.focus(); }} onClick={openList} />{position && <span className="fixed z-[55]" style={position}>
      <Button ref={spotlight} variant="ghost" size="icon" className="gaming-guide-pulse bg-background text-secondary" aria-label={L("Tranzacții recente", "Недавние транзакции")} onClick={openList}><Snowflake className="h-6 w-6" /></Button>
    </span>}<div className="gaming-guide-center pointer-events-none fixed z-[55] text-center text-secondary" role="status"><b>{L("Apasă pe fulg sau oriunde pe ecran pentru a vedea tranzacțiile recente", "Нажми на снежинку или в любом месте экрана, чтобы увидеть недавние транзакции")}</b></div></>, document.body)}
    <Dialog open={open} onOpenChange={(value) => { if (value) openList(); else if (!guideActive) closeList(); }}>
      <DialogPortal><DialogOverlay />
      <DialogPrimitive.Content aria-describedby={undefined} className="gaming-winners-screen fixed inset-0 z-50 flex flex-col bg-background text-foreground"
        onEscapeKeyDown={(e) => { if (guideActive) e.preventDefault(); }} onPointerDownOutside={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => { e.preventDefault(); trigger.current?.focus(); }}>
        <header className="relative flex shrink-0 items-center gap-3 border-b border-border px-4 py-3">
          <Snowflake className="h-6 w-6 shrink-0 text-secondary" />
          <DialogTitle className="min-w-0 flex-1 font-display text-lg">{L("Tranzacții recente", "Недавние транзакции")}</DialogTitle>
          <Button variant="ghost" size="icon" disabled={guideActive && guideStep === "preference"} aria-label={L("Închide tranzacțiile", "Закрыть транзакции")} onClick={closeList} className={guideActive && guideStep === "close" ? "gaming-guide-pulse relative z-[60] shrink-0 bg-background text-secondary" : "shrink-0"}><X /></Button>
        </header>
        {guideActive && <>
          <div className="gaming-guide-shade fixed inset-0 z-[55]" aria-hidden="true" onPointerDown={(e) => e.preventDefault()} onClick={guideStep === "close" ? closeList : undefined} />
          <div className={`gaming-guide-center fixed z-[60] text-center text-secondary ${guideStep === "close" ? "pointer-events-none" : ""}`} role={guideStep === "close" ? "status" : undefined}>
            {guideStep === "preference" ? <div className="space-y-5">
              <p className="font-display text-lg">{L("Vrei să mai apară acest ghid data viitoare?", "Показывать этот гид в следующий раз?")}</p>
              <div className="flex items-center justify-center gap-3"><label htmlFor="shop-repeat-guide" className="text-sm">{L("Arată ghidul data viitoare", "Показывать гид снова")}</label><Switch id="shop-repeat-guide" checked={repeat} onCheckedChange={changeRepeat} /></div>
              <Button onClick={() => { savePreference(repeat); setGuideStep("close"); }}>{L("Continuă", "Продолжить")}</Button>
            </div> : <b>{L("Apasă X sau oriunde pe ecran pentru a închide și a intra în magazin", "Нажми X или в любом месте экрана, чтобы закрыть и перейти в магазин")}</b>}
          </div>
        </>}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain"><div className="mx-auto max-w-2xl"><PurchaseHistory /></div></div>
        {!guideActive && <footer className="gaming-winners-footer flex shrink-0 items-center justify-between gap-4 border-t border-border bg-card px-4 py-4">
          <label htmlFor="shop-repeat-guide" className="text-sm">{L("Arată ghidul data viitoare", "Показывать гид снова")}</label>
          <Switch id="shop-repeat-guide" checked={repeat} onCheckedChange={changeRepeat} />
        </footer>}
      </DialogPrimitive.Content></DialogPortal>
    </Dialog>
  </>;
}
