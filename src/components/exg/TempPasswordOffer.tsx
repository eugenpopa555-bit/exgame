import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useI18n } from "@/lib/i18n";
import { claimTempPassword, tempPasswordOffer } from "@/lib/temp-password-offer.functions";
import { btn, btnGhost } from "@/components/exg/ui";

const CHECK_EVERY_MS = 5000;
const CHECK_FOR_MS = 20 * 60 * 1000;

/**
 * Sign-in screen: while an administrator's offer waits for the typed ID, the screen darkens and a
 * small box hands over the temporary password once. `onUse` enters with it.
 */
export function TempPasswordOffer({ uid, onUse }: { uid: string; onUse: (password: string) => void }) {
  const { lang } = useI18n();
  const ru = lang === "ru";
  const check = useServerFn(tempPasswordOffer);
  const claim = useServerFn(claimTempPassword);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState<string | null>(null);
  const hidden = useRef(false);

  useEffect(() => {
    hidden.current = false;
    setOpen(false);
    setPassword(null);
    if (uid.length < 5) return;
    let active = true;
    const started = Date.now();
    const run = async () => {
      if (!active || hidden.current || document.visibilityState !== "visible") return;
      if (Date.now() - started > CHECK_FOR_MS) return;
      try {
        const r = await check({ data: { uid } });
        if (active && !hidden.current) setOpen(r.open);
      } catch { /* the next check tries again */ }
    };
    const first = setTimeout(() => { void run(); }, 700);
    const timer = setInterval(() => { void run(); }, CHECK_EVERY_MS);
    return () => { active = false; clearTimeout(first); clearInterval(timer); };
  }, [uid, check]);

  if (!open && !password) return null;

  const show = async () => {
    setBusy(true);
    try {
      const r = await claim({ data: { uid } });
      if (r.ok) { hidden.current = true; setPassword(r.password); }
      else if (r.error === "gone") { setOpen(false); toast.error(ru ? "Предложение уже использовано или истекло." : "Oferta a fost deja folosită sau a expirat."); }
      else if (r.error === "too_many") toast.error(ru ? "Слишком много попыток. Попробуйте позже." : "Prea multe încercări. Încearcă mai târziu.");
      else { setOpen(false); toast.error(ru ? "Не получилось. Попросите администратора отправить ещё раз." : "Nu a mers. Cere administratorului să trimită din nou."); }
    } catch { toast.error(ru ? "Ошибка" : "Eroare"); }
    finally { setBusy(false); }
  };
  const close = () => { hidden.current = true; setOpen(false); setPassword(null); };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/85 px-5" role="dialog" aria-modal="true" aria-labelledby="temp-offer-title">
      <div className="glass-card w-full max-w-xs space-y-3 p-5 text-center">
        <h2 id="temp-offer-title" className="text-base font-semibold">{ru ? "Временный пароль" : "Parolă temporară"}</h2>
        {password ? (
          <>
            <p className="text-xs text-muted-foreground">{ru ? `Пароль для ID ${uid}. Показывается один раз.` : `Parola pentru ID ${uid}. Se arată o singură dată.`}</p>
            <p className="select-all font-mono text-2xl tracking-[0.2em]" data-testid="temp-offer-password">{password}</p>
            <button type="button" className={btnGhost} onClick={async () => {
              try { await navigator.clipboard.writeText(password); toast.success(ru ? "Скопировано" : "Copiat"); }
              catch { toast.error(ru ? "Скопируйте вручную" : "Copiază manual"); }
            }}>{ru ? "Скопировать" : "Copiază"}</button>
            <button type="button" className={btn} onClick={() => { const p = password; close(); onUse(p); }}>{ru ? "Войти с ним" : "Intră cu ea"}</button>
            <p className="text-xs text-muted-foreground">{ru ? "После входа сразу задайте свой пароль." : "După intrare îți pui imediat parola ta."}</p>
          </>
        ) : (
          <>
            <p className="text-sm">{ru ? `Администратор отправил временный пароль для ID ${uid}.` : `Administratorul ți-a trimis o parolă temporară pentru ID ${uid}.`}</p>
            <p className="text-xs text-muted-foreground">{ru ? "Старый пароль перестанет работать." : "Parola veche nu va mai funcționa."}</p>
            <button type="button" className={btn} disabled={busy} onClick={() => void show()}>{busy ? "…" : ru ? "Показать пароль" : "Arată parola"}</button>
            <button type="button" className={btnGhost} disabled={busy} onClick={close}>{ru ? "Не сейчас" : "Nu acum"}</button>
          </>
        )}
      </div>
    </div>
  );
}
