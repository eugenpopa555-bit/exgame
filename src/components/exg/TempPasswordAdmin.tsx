import { useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useI18n } from "@/lib/i18n";
import { adminTempPassword } from "@/lib/exg.functions";
import { adminOfferTempPassword } from "@/lib/temp-password-offer.functions";
import { btnGhost, btnSm, field } from "@/components/exg/ui";

type Issued = { uid: string; nickname: string | null; password: string };

/** Admin → password tab: gives one player a temporary password the administrator passes on privately. */
export function TempPasswordAdmin() {
  const { lang } = useI18n();
  const ru = lang === "ru";
  const issue = useServerFn(adminTempPassword);
  const offer = useServerFn(adminOfferTempPassword);
  const [offered, setOffered] = useState<{ uid: string; nickname: string | null; until: string } | null>(null);
  const [uid, setUid] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [issued, setIssued] = useState<Issued | null>(null);
  const valid = /^\d{5,20}$/.test(uid);

  async function run() {
    setBusy(true);
    try {
      const r = await issue({ data: { uid } });
      if (r.ok) { setIssued({ uid: r.uid, nickname: r.nickname, password: r.password }); setUid(""); }
      else if (r.error === "not_found") toast.error(ru ? "Аккаунт с этим ID не найден." : "Nu există cont cu acest ID.");
      else if (r.error === "protected") toast.error(ru ? "Пароль администратора здесь не сбрасывается." : "Parola unui administrator nu se resetează de aici.");
      else if (r.error === "too_many") toast.error(ru ? "Слишком много сбросов. Попробуйте позже." : "Prea multe resetări. Încearcă mai târziu.");
      else toast.error(ru ? "Не удалось сбросить пароль." : "Parola nu a putut fi resetată.");
    } catch { toast.error(ru ? "Ошибка" : "Eroare"); }
    finally { setBusy(false); setConfirming(false); }
  }

  async function send() {
    setBusy(true);
    try {
      const r = await offer({ data: { uid } });
      if (r.ok) { setOffered({ uid: r.uid, nickname: r.nickname, until: new Date(r.expiresAt).toLocaleTimeString(ru ? "ru-RU" : "ro-RO", { hour: "2-digit", minute: "2-digit" }) }); setUid(""); }
      else if (r.error === "not_found") toast.error(ru ? "Аккаунт с этим ID не найден." : "Nu există cont cu acest ID.");
      else if (r.error === "protected") toast.error(ru ? "Пароль администратора здесь не сбрасывается." : "Parola unui administrator nu se resetează de aici.");
      else if (r.error === "too_many") toast.error(ru ? "Слишком много сбросов. Попробуйте позже." : "Prea multe resetări. Încearcă mai târziu.");
      else toast.error(ru ? "Не удалось отправить." : "Nu s-a putut trimite.");
    } catch { toast.error(ru ? "Ошибка" : "Eroare"); }
    finally { setBusy(false); setConfirming(false); }
  }

  return (
    <section className="glass-card mb-3 space-y-3 p-4">
      <div>
        <h2 className="text-base font-semibold">{ru ? "Временный пароль" : "Parolă temporară"}</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {ru
            ? "Игрок войдёт с этим паролем и сразу задаст свой. Выигрыши, кошелёк и клан не меняются. Сбрасывайте только тому, кого знаете как владельца аккаунта."
            : "Jucătorul intră cu această parolă și își pune imediat una proprie. Câștigurile, portofelul și clanul nu se schimbă. Resetează doar cui știi sigur că este proprietarul contului."}
        </p>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <input
          className={field}
          inputMode="numeric"
          aria-label={ru ? "ID Free Fire игрока" : "ID Free Fire al jucătorului"}
          placeholder="ID Free Fire"
          value={uid}
          onChange={(e) => { setUid(e.target.value.replace(/\D/g, "").slice(0, 20)); setConfirming(false); }}
        />
        {!confirming && (
          <button type="button" className={btnSm} disabled={!valid || busy} onClick={() => setConfirming(true)}>
            {ru ? "Сбросить" : "Resetează"}
          </button>
        )}
      </div>
      {!confirming && (
        <button type="button" className={btnGhost} disabled={!valid || busy} onClick={() => void send()}>
          {ru ? "Отправить на экран игрока" : "Trimite pe ecranul jucătorului"}
        </button>
      )}
      {offered && (
        <div role="status" className="space-y-1 rounded-xl border border-primary/50 bg-card p-3 text-xs">
          <p className="truncate font-semibold">{offered.nickname ?? "—"} · ID {offered.uid}</p>
          <p className="text-muted-foreground">
            {ru
              ? `До ${offered.until} на экране входа, где введён этот ID, появится окно с временным паролем. Работает один раз. Отправляйте, только когда игрок уже у телефона.`
              : `Până la ${offered.until}, pe ecranul de intrare unde este scris acest ID apare caseta cu parola temporară. Merge o singură dată. Trimite doar când jucătorul este deja lângă telefon.`}
          </p>
        </div>
      )}
      {confirming && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="min-w-0 flex-1">{ru ? `Старый пароль ID ${uid} перестанет работать.` : `Parola veche a ID-ului ${uid} nu va mai funcționa.`}</span>
          <button type="button" className={btnGhost} disabled={busy} onClick={() => setConfirming(false)}>{ru ? "Отмена" : "Anulează"}</button>
          <button type="button" className={btnSm} disabled={busy} onClick={() => void run()}>{ru ? "Да, сбросить" : "Da, resetează"}</button>
        </div>
      )}
      {issued && (
        <div role="status" className="space-y-2 rounded-xl border border-primary/50 bg-card p-3">
          <p className="truncate text-xs text-muted-foreground">{issued.nickname ?? "—"} · ID {issued.uid}</p>
          <p className="select-all font-mono text-2xl tracking-[0.2em]">{issued.password}</p>
          <p className="text-xs text-muted-foreground">
            {ru ? "Пароль показывается один раз. Отправьте его игроку лично." : "Parola se arată o singură dată. Trimite-o jucătorului în privat."}
          </p>
          <div className="flex gap-2">
            <button type="button" className={btnSm} onClick={async () => {
              try { await navigator.clipboard.writeText(issued.password); toast.success(ru ? "Скопировано" : "Copiat"); }
              catch { toast.error(ru ? "Скопируйте вручную" : "Copiază manual"); }
            }}>{ru ? "Скопировать" : "Copiază"}</button>
            <button type="button" className={btnGhost} onClick={() => setIssued(null)}>{ru ? "Скрыть" : "Ascunde"}</button>
          </div>
        </div>
      )}
    </section>
  );
}
