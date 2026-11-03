import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { registerPlayer } from "@/lib/exg.functions";
import { forgetUid, getSavedUid, signInFromDevice, signInWithId } from "@/lib/device-account";
import { PageHeader } from "@/components/exg/AppFrame";
import { ForgotPassword } from "@/components/exg/ForgotPassword";
import { btn, field } from "@/components/exg/ui";

const REGIONS = ["EU", "IND", "BR", "SG", "RU", "ID", "TW", "US", "VN", "TH", "ME", "PK", "CIS", "BD", "NA", "SAC"];

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>) => ({ next: typeof s["next"] === "string" && s["next"].startsWith("/") ? s["next"] : undefined }),
  head: () => ({
    meta: [
      { title: "Intră cu ID Free Fire — EX GAMING" },
      { name: "description", content: "Intră în EX GAMING cu ID-ul Free Fire și parola ta." },
      { property: "og:title", content: "Intră cu ID Free Fire — EX GAMING" },
      { property: "og:description", content: "Intră în EX GAMING cu ID-ul Free Fire și parola ta." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { t, lang } = useI18n();
  const { userId } = useAuth();
  const { next } = Route.useSearch();
  const navigate = useNavigate();
  const register = useServerFn(registerPlayer);
  const [tab, setTab] = useState<"login" | "register" | "forgot">("register");
  const [savedUid, setSavedUid] = useState<string | null>(null);
  const [mode, setMode] = useState<"member" | "leader">("member");
  const [region, setRegion] = useState("EU");
  const [uid, setUid] = useState("");
  const [nickname, setNickname] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [clanName, setClanName] = useState("");
  const [guildId, setGuildId] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (userId) navigate({ to: next ?? "/profil", replace: true });
  }, [userId, next, navigate]);

  useEffect(() => {
    const s = getSavedUid();
    if (s) {
      setSavedUid(s);
      setUid(s);
      setTab("login");
    }
    signInFromDevice();
  }, []);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const ok = await signInWithId(uid, pw);
    setBusy(false);
    if (!ok) toast.error(t("wrongLogin"));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw !== pw2) { toast.error(t("pwMismatch")); return; }
    setBusy(true);
    try {
      const r = await register({ data: { uid, nickname, region, secret: pw, clanName: mode === "leader" ? clanName : "", guildId: mode === "leader" ? guildId : "" } });
      if (!r.ok) {
        toast.error(r.error === "uid_taken" ? t("idUsed") : r.error === "clan_exists" ? t("clanExists") : r.error === "weak_password" ? t("weakPw") : t("invalid"));
        return;
      }
      if (!(await signInWithId(uid, pw))) toast.error(t("error"));
    } catch {
      toast.error(t("error"));
    } finally {
      setBusy(false);
    }
  };

  const tabs = (
    <div className="grid grid-cols-2 rounded-full border border-border bg-card p-1 text-sm font-semibold">
      {(["login", "register"] as const).map((m) => (
        <button key={m} type="button" onClick={() => setTab(m)} className={`rounded-full py-2 transition-colors ${tab === m ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>
          {m === "login" ? t("loginTab") : t("registerTab")}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <PageHeader />
      <main className="px-4">
        {tab === "forgot" ? (
          <ForgotPassword initialUid={uid} onBack={() => setTab("login")} />
        ) : tab === "login" ? (
          <form onSubmit={login} className="glass-card space-y-3 p-5">
            <h1 className="text-xl">{savedUid ? t("welcomeBack") : t("ffIdLogin")}</h1>
            {tabs}
            {savedUid ? (
              <div className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-sm">
                <span>ID {savedUid}</span>
                <button type="button" className="text-xs text-secondary" onClick={() => { forgetUid(); setSavedUid(null); setUid(""); }}>
                  {t("otherId")}
                </button>
              </div>
            ) : (
              <input className={field} inputMode="numeric" required minLength={5} placeholder={t("ffId")} value={uid} onChange={(e) => setUid(e.target.value.replace(/\D/g, ""))} />
            )}
            <input className={field} type="password" autoComplete="current-password" required minLength={6} placeholder={t("passwordPh")} value={pw} onChange={(e) => setPw(e.target.value)} autoFocus={!!savedUid} />
            <button className={btn} disabled={busy}>{busy ? t("loading") : t("enter")}</button>
            <button type="button" className="w-full text-center text-sm text-secondary" onClick={() => setTab("forgot")}>
              {lang === "ru" ? "Забыли пароль?" : "Ai uitat parola?"}
            </button>
          </form>
        ) : (
          <form onSubmit={submit} className="glass-card space-y-3 p-5">
            <h1 className="text-xl">{t("ffIdLogin")}</h1>
            {tabs}
            <div className="grid grid-cols-2 rounded-full border border-border bg-card p-1 text-xs font-semibold">
              {(["member", "leader"] as const).map((m) => (
                <button key={m} type="button" onClick={() => setMode(m)} className={`rounded-full py-1.5 transition-colors ${mode === m ? "bg-secondary text-secondary-foreground" : "text-muted-foreground"}`}>
                  {m === "member" ? t("asPlayer") : t("asLeader")}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <select className={field} value={region} onChange={(e) => setRegion(e.target.value)} aria-label={t("region")}>
                {REGIONS.map((r) => <option key={r}>{r}</option>)}
              </select>
              <input className={`${field} col-span-2`} inputMode="numeric" required minLength={5} placeholder={t("ffId")} value={uid} onChange={(e) => setUid(e.target.value.replace(/\D/g, ""))} />
            </div>
            <input className={field} required minLength={2} maxLength={30} placeholder={t("gameName")} value={nickname} onChange={(e) => setNickname(e.target.value)} />
            {mode === "leader" && (
              <>
                <input className={field} required minLength={2} maxLength={40} placeholder={t("clanName")} value={clanName} onChange={(e) => setClanName(e.target.value)} />
                <input className={field} inputMode="numeric" placeholder={t("gameClanId")} value={guildId} onChange={(e) => setGuildId(e.target.value.replace(/\D/g, ""))} />
              </>
            )}
            <input className={field} type="password" autoComplete="new-password" required minLength={6} maxLength={72} placeholder={t("passwordPh")} value={pw} onChange={(e) => setPw(e.target.value)} />
            <input className={field} type="password" autoComplete="new-password" required minLength={6} maxLength={72} placeholder={t("password2Ph")} value={pw2} onChange={(e) => setPw2(e.target.value)} />
            <button className={btn} disabled={busy}>{busy ? t("loading") : t("enter")}</button>
            <p className="text-center text-xs text-muted-foreground">{t("pwNote")}</p>
            <p className="text-center text-xs text-muted-foreground">{t("noGarena")}</p>
          </form>
        )}
      </main>
    </>
  );
}
