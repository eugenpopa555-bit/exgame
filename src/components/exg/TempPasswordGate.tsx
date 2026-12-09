import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { finishTempPassword } from "@/lib/exg.functions";
import { NEW_PASSWORD_MIN, needsOwnPassword } from "@/lib/password-recovery";
import { btn, field } from "@/components/exg/ui";

/**
 * After signing in with an administrator-issued password, the player must choose an own one before using the app.
 * The app itself stays unmounted meanwhile, so no other popup can cover or lock this form.
 */
export function TempPasswordGate({ children }: { children: ReactNode }) {
  const { session, userId, signOut } = useAuth();
  const { lang } = useI18n();
  const ru = lang === "ru";
  const finish = useServerFn(finishTempPassword);
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [doneFor, setDoneFor] = useState<string | null>(null);
  useEffect(() => { setPw(""); setAgain(""); }, [userId]);

  if (!userId || doneFor === userId || !needsOwnPassword(session?.user.app_metadata)) return <>{children}</>;
  const ok = pw.length >= NEW_PASSWORD_MIN && pw === again;

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="temp-password-title" className="fixed inset-0 z-[95] flex items-center justify-center bg-background p-5">
      <form
        className="glass-card w-full max-w-[340px] space-y-3 p-5"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!ok || busy) return;
          setBusy(true);
          try {
            const { error } = await supabase.auth.updateUser({ password: pw });
            if (error) { toast.error(ru ? "Этот пароль не подходит. Выберите другой." : "Parola aceasta nu este acceptată. Alege alta."); return; }
            await finish();
            setDoneFor(userId);
            await supabase.auth.refreshSession();
            toast.success(ru ? "Пароль изменён." : "Parola a fost schimbată.");
          } catch { toast.error(ru ? "Не удалось сохранить. Попробуйте ещё раз." : "Nu s-a putut salva. Încearcă din nou."); }
          finally { setBusy(false); }
        }}
      >
        <h1 id="temp-password-title" className="text-xl">{ru ? "Задайте свой пароль" : "Pune-ți parola ta"}</h1>
        <p className="text-xs text-muted-foreground">
          {ru ? "Вы вошли с временным паролем. Выберите новый, который знаете только вы." : "Ai intrat cu o parolă temporară. Alege una nouă, pe care o știi doar tu."}
        </p>
        <input className={field} type="password" autoComplete="new-password" minLength={NEW_PASSWORD_MIN} required value={pw} onChange={(e) => setPw(e.target.value)} placeholder={ru ? "Новый пароль" : "Parolă nouă"} aria-label={ru ? "Новый пароль" : "Parolă nouă"} />
        <input className={field} type="password" autoComplete="new-password" minLength={NEW_PASSWORD_MIN} required value={again} onChange={(e) => setAgain(e.target.value)} placeholder={ru ? "Повторите пароль" : "Repetă parola"} aria-label={ru ? "Повторите пароль" : "Repetă parola"} />
        {again.length > 0 && pw !== again && <p role="alert" className="text-xs text-destructive">{ru ? "Пароли не совпадают." : "Parolele nu sunt la fel."}</p>}
        <button className={btn} disabled={!ok || busy}>{ru ? "Сохранить пароль" : "Salvează parola"}</button>
        <button type="button" className="w-full text-center text-xs text-muted-foreground underline" disabled={busy} onClick={() => void signOut()}>{ru ? "Выйти" : "Ieși din cont"}</button>
      </form>
    </div>
  );
}
