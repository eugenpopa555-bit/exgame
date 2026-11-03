import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useI18n } from "@/lib/i18n";
import { checkPasswordReset, completePasswordReset, requestPasswordReset } from "@/lib/exg.functions";
import { signInWithId } from "@/lib/device-account";
import { btn, field } from "./ui";

const STORE = "exg-reset-request";
type Saved = { requestId: string; secret: string; uid: string };

const TXT = {
  ro: {
    title: "Ai uitat parola?",
    hint: "Scrie ID-ul tău Free Fire și trimite cererea. Administratorul o aprobă, iar codul apare aici automat.",
    send: "Trimite cererea",
    notFound: "Nu există cont cu acest ID.",
    waiting: "Cererea a fost trimisă. Așteaptă aprobarea administratorului — nu închide pagina.",
    rejected: "Cererea a fost respinsă. Poți trimite alta.",
    expired: "Cererea a expirat. Trimite alta.",
    code: "Cod de confirmare",
    codeReady: "Codul a sosit și a fost pus automat.",
    newPw: "Parola nouă (min. 6 caractere)",
    newPw2: "Confirmă parola nouă",
    save: "Salvează parola nouă",
    badCode: "Cod greșit.",
    done: "Parola a fost schimbată!",
    back: "← Înapoi la intrare",
    again: "Trimite altă cerere",
  },
  ru: {
    title: "Забыли пароль?",
    hint: "Введите свой ID Free Fire и отправьте запрос. Администратор одобрит его, и код появится здесь автоматически.",
    send: "Отправить запрос",
    notFound: "Аккаунта с таким ID нет.",
    waiting: "Запрос отправлен. Ждите одобрения администратора — не закрывайте страницу.",
    rejected: "Запрос отклонён. Можно отправить новый.",
    expired: "Запрос истёк. Отправьте новый.",
    code: "Код подтверждения",
    codeReady: "Код пришёл и вставлен автоматически.",
    newPw: "Новый пароль (мин. 6 символов)",
    newPw2: "Подтвердите новый пароль",
    save: "Сохранить новый пароль",
    badCode: "Неверный код.",
    done: "Пароль изменён!",
    back: "← Назад ко входу",
    again: "Отправить новый запрос",
  },
};

export function ForgotPassword({ initialUid, onBack }: { initialUid: string; onBack: () => void }) {
  const { lang, t } = useI18n();
  const L = TXT[lang === "ru" ? "ru" : "ro"];
  const request = useServerFn(requestPasswordReset);
  const check = useServerFn(checkPasswordReset);
  const complete = useServerFn(completePasswordReset);
  const [uid, setUid] = useState(initialUid);
  const [req, setReq] = useState<Saved | null>(null);
  const [status, setStatus] = useState<string>("idle");
  const [code, setCode] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) {
        const s = JSON.parse(raw) as Saved;
        setReq(s);
        setUid(s.uid);
        setStatus("pending");
      }
    } catch {}
  }, []);

  // Poll until the admin decides; the code is auto-filled when approved.
  useEffect(() => {
    if (!req || status !== "pending") return;
    let live = true;
    const tick = async () => {
      try {
        const r = await check({ data: { requestId: req.requestId, secret: req.secret } });
        if (!live) return;
        if (r.status === "approved" && r.code) {
          setCode(r.code);
          setStatus("approved");
          toast.success(L.codeReady);
        } else if (r.status !== "pending") {
          setStatus(r.status);
          localStorage.removeItem(STORE);
        }
      } catch {}
    };
    tick();
    const id = setInterval(tick, 4000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [req, status, check, L.codeReady]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await request({ data: { uid } });
      if (!r.ok) { toast.error(r.error === "not_found" ? L.notFound : t("invalid")); return; }
      const s = { requestId: r.requestId, secret: r.secret, uid };
      localStorage.setItem(STORE, JSON.stringify(s));
      setReq(s);
      setStatus("pending");
    } catch {
      toast.error(t("error"));
    } finally {
      setBusy(false);
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!req) return;
    if (pw !== pw2) { toast.error(t("pwMismatch")); return; }
    setBusy(true);
    try {
      const r = await complete({ data: { requestId: req.requestId, secret: req.secret, code, password: pw } });
      if (!r.ok) {
        toast.error(r.error === "bad_code" ? L.badCode : r.error === "weak_password" ? t("weakPw") : L.expired);
        if (r.error === "expired") { localStorage.removeItem(STORE); setStatus("expired"); }
        return;
      }
      localStorage.removeItem(STORE);
      toast.success(L.done);
      await signInWithId(r.uid, pw);
    } catch {
      toast.error(t("error"));
    } finally {
      setBusy(false);
    }
  };

  const reset = () => { localStorage.removeItem(STORE); setReq(null); setStatus("idle"); setCode(""); };

  return (
    <div className="glass-card space-y-3 p-5">
      <h1 className="text-xl">🔑 {L.title}</h1>
      {status === "approved" ? (
        <form onSubmit={save} className="space-y-3">
          <label className="block text-xs text-muted-foreground">{L.code}</label>
          <input className={`${field} text-center font-display text-2xl tracking-[0.4em]`} inputMode="numeric" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
          <input className={field} type="password" autoComplete="new-password" required minLength={6} maxLength={72} placeholder={L.newPw} value={pw} onChange={(e) => setPw(e.target.value)} />
          <input className={field} type="password" autoComplete="new-password" required minLength={6} maxLength={72} placeholder={L.newPw2} value={pw2} onChange={(e) => setPw2(e.target.value)} />
          {pw2 && pw !== pw2 && <p className="text-xs text-destructive">{t("pwMismatch")}</p>}
          <button className={btn} disabled={busy}>{busy ? t("loading") : L.save}</button>
        </form>
      ) : status === "pending" ? (
        <div className="space-y-3 text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-primary/30 border-t-primary" />
          <p className="text-sm">ID {uid}</p>
          <p className="text-sm text-muted-foreground">{L.waiting}</p>
          <button type="button" className="text-xs text-secondary" onClick={reset}>{L.again}</button>
        </div>
      ) : (
        <form onSubmit={send} className="space-y-3">
          <p className="text-sm text-muted-foreground">{status === "rejected" ? L.rejected : status === "expired" ? L.expired : L.hint}</p>
          <input className={field} inputMode="numeric" required minLength={5} placeholder={t("ffId")} value={uid} onChange={(e) => setUid(e.target.value.replace(/\D/g, ""))} />
          <button className={btn} disabled={busy}>{busy ? t("loading") : L.send}</button>
        </form>
      )}
      <button type="button" className="w-full text-center text-xs text-muted-foreground" onClick={onBack}>{L.back}</button>
    </div>
  );
}

const PW_TXT = {
  ro: { title: "Schimbă parola", cur: "Parola actuală", nw: "Parola nouă", nw2: "Confirmă parola nouă", save: "Salvează", ok: "Parola a fost schimbată.", bad: "Parola actuală e greșită." },
  ru: { title: "Сменить пароль", cur: "Текущий пароль", nw: "Новый пароль", nw2: "Подтвердите новый пароль", save: "Сохранить", ok: "Пароль изменён.", bad: "Текущий пароль неверный." },
};

export function ChangePassword({ uid }: { uid: string | null | undefined }) {
  const { lang, t } = useI18n();
  const L = PW_TXT[lang === "ru" ? "ru" : "ro"];
  const [open, setOpen] = useState(false);
  const [cur, setCur] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="px-5 py-3 text-sm">
      <button className="flex w-full items-center justify-between" onClick={() => setOpen((v) => !v)}>
        🔒 {L.title} <span className={`text-muted-foreground transition-transform ${open ? "rotate-90" : ""}`}>›</span>
      </button>
      {open && (
        <form
          className="mt-3 space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (pw !== pw2) { toast.error(t("pwMismatch")); return; }
            if (!uid) return;
            setBusy(true);
            try {
              const { supabase } = await import("@/integrations/supabase/client");
              const { playerEmail } = await import("@/lib/device-account");
              const chk = await supabase.auth.signInWithPassword({ email: playerEmail(uid), password: cur });
              if (chk.error) { toast.error(L.bad); return; }
              const { error } = await supabase.auth.updateUser({ password: pw, current_password: cur } as { password: string });
              if (error) { toast.error(t("weakPw")); return; }
              toast.success(L.ok);
              setCur(""); setPw(""); setPw2(""); setOpen(false);
            } finally {
              setBusy(false);
            }
          }}
        >
          <input className={field} type="password" autoComplete="current-password" required placeholder={L.cur} value={cur} onChange={(e) => setCur(e.target.value)} />
          <input className={field} type="password" autoComplete="new-password" required minLength={6} maxLength={72} placeholder={L.nw} value={pw} onChange={(e) => setPw(e.target.value)} />
          <input className={field} type="password" autoComplete="new-password" required minLength={6} maxLength={72} placeholder={L.nw2} value={pw2} onChange={(e) => setPw2(e.target.value)} />
          {pw2 && pw !== pw2 && <p className="text-xs text-destructive">{t("pwMismatch")}</p>}
          <button className={btn} disabled={busy}>{busy ? t("loading") : L.save}</button>
        </form>
      )}
    </div>
  );
}
