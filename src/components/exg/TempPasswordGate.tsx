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
  const [current, setCurrent] = useState("");
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [doneFor, setDoneFor] = useState<string | null>(null);
  useEffect(() => { setCurrent(""); setPw(""); setAgain(""); }, [userId]);

  if (!userId || doneFor === userId || !needsOwnPassword(session?.user.app_metadata)) return <>{children}</>;
  const ok = current.length > 0 && pw.length >= NEW_PASSWORD_MIN && pw === again;

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="temp-password-title" className="fixed inset-0 z-[95] flex items-center justify-center bg-background p-5">
      <form
        className="glass-card w-full max-w-[340px] space-y-3 p-5"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!ok || busy) return;
          setBusy(true);
          try {
            const { error } = await supabase.auth.updateUser({ password: pw, current_password: current });
            if (error) {
              const wrongCurrent = error.code === "invalid_credentials" || error.code === "current_password_required";
              const weak = error.code === "weak_password" || error.message.toLowerCase().includes("weak");
              toast.error(wrongCurrent
                ? (ru ? "Введите правильно временный пароль, с которым вы вошли." : "Introdu corect parola temporară cu care ai intrat.")
                : weak
                  ? (ru ? "Этот пароль слишком легко угадать. Выберите более надёжный." : "Parola nouă este prea ușor de ghicit. Alege una mai sigură.")
                  : (ru ? "Не удалось изменить пароль. Попробуйте ещё раз." : "Nu s-a putut schimba parola. Încearcă din nou."));
              return;
            }
            await finish();
            setCurrent(""); setPw(""); setAgain("");
            setDoneFor(userId);
            await supabase.auth.refreshSession();
            toast.success(ru ? "Пароль изменён." : "Parola a fost schimbată.");
          } catch { toast.error(ru ? "Не удалось сохранить. Попробуйте ещё раз." : "Nu s-a putut salva. Încearcă din nou."); }
          finally { setBusy(false); }
        }}
      >
        <h1 id="temp-password-title" className="text-xl">{ru ? "Задайте свой пароль" : "Pune-ți parola ta"}</h1>
        <p className="text-xs text-muted-foreground">
          {ru ? "Введите временный пароль, с которым вы вошли, затем выберите свой новый пароль." : "Introdu parola temporară cu care ai intrat, apoi alege parola ta nouă."}
        </p>
        <input className={field} type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} placeholder={ru ? "Временный пароль" : "Parola temporară"} aria-label={ru ? "Временный пароль" : "Parola temporară"} />
        <input className={field} type="password" autoComplete="new-password" minLength={NEW_PASSWORD_MIN} required value={pw} onChange={(e) => setPw(e.target.value)} placeholder={ru ? "Новый пароль" : "Parolă nouă"} aria-label={ru ? "Новый пароль" : "Parolă nouă"} />
        <input className={field} type="password" autoComplete="new-password" minLength={NEW_PASSWORD_MIN} required value={again} onChange={(e) => setAgain(e.target.value)} placeholder={ru ? "Повторите пароль" : "Repetă parola"} aria-label={ru ? "Повторите пароль" : "Repetă parola"} />
        {again.length > 0 && pw !== again && <p role="alert" className="text-xs text-destructive">{ru ? "Пароли не совпадают." : "Parolele nu sunt la fel."}</p>}
        <button className={btn} disabled={!ok || busy}>{ru ? "Сохранить пароль" : "Salvează parola"}</button>
        <button type="button" className="w-full text-center text-xs text-muted-foreground underline" disabled={busy} onClick={() => void signOut()}>{ru ? "Выйти" : "Ieși din cont"}</button>
      </form>
    </div>
  );
}
