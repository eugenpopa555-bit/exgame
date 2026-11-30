import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useI18n } from "@/lib/i18n";
import { checkPasswordReset, completePasswordReset, requestPasswordReset } from "@/lib/exg.functions";
import { signInWithId } from "@/lib/device-account";
import { btn, field } from "./ui";
import { Button } from '@/components/ui/button';
import { requestTelegramReset } from '@/lib/password-recovery.functions';
import { copiedRecoveryCode, recoverySeconds } from '@/lib/password-recovery';
import { ClipboardPaste, Headset } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { readConfirmedAccount, saveConfirmedAccount, type ScanAccount } from '@/lib/account-scan';
import { AccountScanner, ConfirmedAccount } from './AccountScanner';

const STORE = "exg-reset-request";
type Saved = { requestId: string; secret: string; uid: string; expiresAt?: string; mode?: 'telegram' | 'admin' };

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
  const telegram = useServerFn(requestTelegramReset);
  const [mode, setMode] = useState<'telegram' | 'admin'>('telegram');
  const [seconds, setSeconds] = useState(60);
  const [uid, setUid] = useState(initialUid);
  const [req, setReq] = useState<Saved | null>(null);
  const [status, setStatus] = useState<string>("idle");
  const [code, setCode] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [account, setAccount] = useState<ScanAccount | null>(null);
  const [scanning, setScanning] = useState(false);
  const changeAccount = () => { saveConfirmedAccount(null); setAccount(null); };

  useEffect(() => {
    const confirmed = readConfirmedAccount();
    if (confirmed) { setAccount(confirmed); setUid(confirmed.uid); }
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) {
        const s = JSON.parse(raw) as Saved;
        setReq(s);
        setUid(s.uid);
        setMode(s.mode ?? 'admin');
        setStatus(s.mode === 'telegram' ? 'approved' : 'pending');
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!req?.expiresAt || req.mode !== 'telegram' || status !== 'approved') return;
    const tick = () => {
      const remaining = recoverySeconds(req.expiresAt ?? '');
      setSeconds(remaining);
      if (!remaining) { setStatus('expired'); localStorage.removeItem(STORE); }
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [req, status]);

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
      if (mode === 'telegram') {
        const r = await telegram({ data: { uid } });
        if (!r.ok) { toast.error(lang === 'ru' ? 'Не удалось отправить код. Попробуйте позже.' : 'Codul nu a putut fi trimis. Încearcă mai târziu.'); return; }
        const s: Saved = { requestId: r.requestId, secret: r.secret, uid, mode, expiresAt: r.expiresAt };
        localStorage.setItem(STORE, JSON.stringify(s)); setReq(s); setCode(''); setStatus('approved');
        return;
      }
      const r = await request({ data: { uid } });
      if (!r.ok) { toast.error(r.error === "not_found" ? L.notFound : t("invalid")); return; }
      const s: Saved = { requestId: r.requestId, secret: r.secret, uid, mode: 'admin' };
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
      {scanning && <AccountScanner uid={uid} onClose={() => setScanning(false)} onConfirm={(found) => { saveConfirmedAccount(found); setAccount(found); setUid(found.uid); setScanning(false); }} />}
      {status === 'idle' && account && <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant={mode === 'telegram' ? 'default' : 'outline'} onClick={() => setMode('telegram')}>Telegram</Button>
        <Button type="button" variant={mode === 'admin' ? 'default' : 'outline'} onClick={() => setMode('admin')}>{lang === 'ru' ? 'Администратор' : 'Administrator'}</Button>
      </div>}
      {status === "approved" ? (
        <form onSubmit={save} className="space-y-3">
          {req?.mode === 'telegram' && <>
            <p className="text-sm text-muted-foreground">{lang === 'ru' ? 'Если Telegram был подключён, код придёт туда. Введите его ниже.' : 'Dacă Telegram era conectat, codul ajunge acolo. Introdu-l mai jos.'}</p>
            <p className="text-center font-display text-secondary" aria-live="polite">{seconds}s</p>
          </>}
          <label className="block text-xs text-muted-foreground">{L.code}</label>
          <input className={`${field} text-center font-display text-2xl`} aria-label={L.code} autoComplete="one-time-code" inputMode="numeric" minLength={6} maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
          {req?.mode === 'telegram' && <>
            <Button type="button" variant="outline" className="w-full" onClick={async () => {
              try {
                const value = copiedRecoveryCode(await navigator.clipboard.readText());
                if (!value) { toast.error(L.badCode); return; }
                if (!req.expiresAt || recoverySeconds(req.expiresAt) <= 0) { setStatus('expired'); localStorage.removeItem(STORE); return; }
                setCode(value);
              } catch {
                toast.error(lang === 'ru' ? 'Нажмите на поле кода и выберите «Вставить».' : 'Apasă în câmpul codului și alege „Lipește”.');
              }
            }}><ClipboardPaste className="h-4 w-4" />{lang === 'ru' ? 'Вставить код' : 'Lipește codul'}</Button>
            <p className="text-xs text-destructive" role="note">{lang === 'ru' ? 'Если вы не запрашивали восстановление, не копируйте и не вводите код. Никому его не сообщайте.' : 'Dacă nu ai cerut tu recuperarea, nu copia și nu introduce codul. Nu îl transmite nimănui.'}</p>
          </>}
          <input className={field} type="password" autoComplete="new-password" required minLength={6} maxLength={72} placeholder={L.newPw} value={pw} onChange={(e) => setPw(e.target.value)} />
          <input className={field} type="password" autoComplete="new-password" required minLength={6} maxLength={72} placeholder={L.newPw2} value={pw2} onChange={(e) => setPw2(e.target.value)} />
          {pw2 && pw !== pw2 && <p className="text-xs text-destructive">{t("pwMismatch")}</p>}
          <Button className="w-full" disabled={busy}>{busy ? t("loading") : L.save}</Button>
        </form>
      ) : status === "pending" ? (
        <div className="space-y-3 text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-primary/30 border-t-primary" />
          <p className="text-sm">ID {uid}</p>
          <p className="text-sm text-muted-foreground">{L.waiting}</p>
          <button type="button" className="text-xs text-secondary" onClick={reset}>{L.again}</button>
        </div>
      ) : !account ? (
        <form onSubmit={(e) => { e.preventDefault(); if (uid.length >= 5) setScanning(true); }} className="space-y-3">
          <p className="text-sm text-muted-foreground">{status === "rejected" ? L.rejected : status === "expired" ? L.expired : lang === 'ru' ? 'Введите свой ID Free Fire — мы найдём твой аккаунт в EX GAMING.' : 'Scrie ID-ul tău Free Fire și îți căutăm contul în EX GAMING.'}</p>
          <input className={field} inputMode="numeric" required minLength={5} maxLength={15} placeholder={t("ffId")} aria-label={t("ffId")} value={uid} onChange={(e) => setUid(e.target.value.replace(/\D/g, ""))} />
          <Button className="w-full" disabled={uid.length < 5}>{lang === 'ru' ? 'Найти аккаунт' : 'Caută contul'}</Button>
        </form>
      ) : (
        <form onSubmit={send} className="space-y-3">
          <ConfirmedAccount account={account} onChange={changeAccount} />
          <p className="text-sm text-muted-foreground">{status === "rejected" ? L.rejected : status === "expired" ? L.expired : mode === 'telegram' ? (lang === 'ru' ? 'Код отправляется только в Telegram, подключённый заранее. Он действует 60 секунд. Без Telegram выберите администратора.' : 'Codul se trimite doar pe Telegram conectat anterior contului. Expiră după 60 de secunde. Fără Telegram, alege Administrator.') : L.hint}</p>
          <Button className="w-full" disabled={busy}>{busy ? t("loading") : mode === 'telegram' ? (lang === 'ru' ? 'Отправить код в Telegram' : 'Trimite cod pe Telegram') : L.send}</Button>
          <Button asChild type="button" variant="outline" className="w-full"><Link to="/suport"><Headset className="h-4 w-4" />{lang === 'ru' ? 'Написать в поддержку' : 'Intră la suport'}</Link></Button>
          {status !== 'idle' && <Button type="button" variant="ghost" className="w-full" onClick={reset}>{L.again}</Button>}
        </form>
      )}
      <Button type="button" variant="ghost" className="w-full text-xs text-muted-foreground" onClick={onBack}>{L.back}</Button>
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
