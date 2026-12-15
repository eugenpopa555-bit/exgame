import { Mail, X } from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import { LOGIN_HELP_EMAIL, loginHelpMailto, loginHelpMessage } from "@/lib/login-help";
import { btn, btnGhost } from "@/components/exg/ui";

/** Sign-in screen, after several wrong passwords: a ready request the player copies or e-mails to the administrator. */
export function LoginHelp({ uid, onClose }: { uid: string; onClose: () => void }) {
  const { lang } = useI18n();
  const ru = lang === "ru";
  const message = loginHelpMessage(uid, lang).body;
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); toast.success(ru ? "Скопировано" : "Copiat"); }
    catch { toast.error(ru ? "Скопируйте вручную" : "Copiază manual"); }
  };
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 px-5" role="dialog" aria-modal="true" aria-labelledby="login-help-title">
      <div className="glass-card relative w-full max-w-xs space-y-3 p-5">
        <button type="button" onClick={onClose} aria-label={ru ? "Закрыть" : "Închide"} className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full border border-border bg-card">
          <X className="h-4 w-4" />
        </button>
        <h2 id="login-help-title" className="pr-9 text-base font-semibold">{ru ? "Не получается войти?" : "Nu reușești să intri?"}</h2>
        <p className="text-xs text-muted-foreground">
          {ru ? "Отправьте это сообщение администратору. Он ответит временным паролем." : "Trimite acest mesaj administratorului. El îți răspunde cu o parolă temporară."}
        </p>
        <p className="select-all whitespace-pre-line rounded-xl border border-border bg-card p-3 text-sm" data-testid="login-help-message">{message}</p>
        <button type="button" className={btnGhost} onClick={() => void copy(message)}>{ru ? "Скопировать сообщение" : "Copiază mesajul"}</button>
        <button type="button" className="block w-full break-all text-center text-sm font-semibold text-secondary" onClick={() => void copy(LOGIN_HELP_EMAIL)}>{LOGIN_HELP_EMAIL}</button>
        <a className={`${btn} inline-flex items-center justify-center gap-2`} href={loginHelpMailto(uid, lang)} target="_blank" rel="noreferrer">
          <Mail className="h-4 w-4" />{ru ? "Отправить на почту" : "Trimite pe e-mail"}
        </a>
      </div>
    </div>
  );
}
