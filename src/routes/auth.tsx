import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Headset } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { lookupForSignup, registerPlayer } from "@/lib/exg.functions";
import { forgetUid, restoreSavedUid, signInFromDevice, signInWithId } from "@/lib/device-account";
import { PageHeader } from "@/components/exg/AppFrame";
import { ForgotPassword } from "@/components/exg/ForgotPassword";
import { LoginHelp } from "@/components/exg/LoginHelp";
import { loginHelpDue } from "@/lib/login-help";
import { TempPasswordOffer } from "@/components/exg/TempPasswordOffer";
import { btn, field } from "@/components/exg/ui";
import { Button } from "@/components/ui/button";
import { defaultAvatarUrl, type AvatarChoice } from "@/lib/default-avatars";
import { takeRecoveryCodeIntent } from "@/lib/account-scan";
import freeFireInk from "@/assets/free-fire-wordmark-ink.png.asset.json";

const REGIONS = ["RU"];

export const Route = createFileRoute("/auth")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>) => ({ next: typeof s["next"] === "string" && s["next"].startsWith("/") ? s["next"] : undefined }),
  head: () => ({
    meta: [
      { name: "robots", content: "noindex" },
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

function AuthTitle({ text }: { text: string }) {
  const cut = text.toLowerCase().lastIndexOf("free fire");
  if (cut < 0) return <h1>{text}</h1>;
  return (
    <h1 aria-label={text}>
      <span>{text.slice(0, cut).trim()}</span>
      <img src={freeFireInk.url} alt="" width={900} height={147} />
    </h1>
  );
}

function AuthPage() {
  const { t, lang } = useI18n();
  const { userId } = useAuth();
  const { next } = Route.useSearch();
  const navigate = useNavigate();
  const register = useServerFn(registerPlayer);
  const [tab, setTab] = useState<"login" | "register" | "forgot">("login");
  const [savedUid, setSavedUid] = useState<string | null>(null);
  const [mode, setMode] = useState<"member" | "leader">("member");
  const [region, setRegion] = useState("RU");
  const [uid, setUid] = useState("");
  const [nickname, setNickname] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [avatarChoice, setAvatarChoice] = useState<AvatarChoice | null>(null);
  const [clanName, setClanName] = useState("");
  const [guildId, setGuildId] = useState("");
  const [busy, setBusy] = useState(false);
  const [failures, setFailures] = useState(0);
  const [help, setHelp] = useState(false);
  const lookup = useServerFn(lookupForSignup);
  type Found = Extract<Awaited<ReturnType<typeof lookupForSignup>>, { ok: true }>;
  const [found, setFound] = useState<Found | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [manual, setManual] = useState(false);
  const ru = lang === "ru";
  useEffect(() => {
    if (tab !== "register" || uid.length < 5 || found || confirmed || busy) return;
    const timer = setTimeout(() => { void find(); }, 900);
    return () => clearTimeout(timer);
  }, [uid, region, tab]);
  const resetFound = () => { setFound(null); setConfirmed(false); setManual(false); };
  const find = async () => {
    if (uid.length < 5) { toast.error(t("invalid")); return; }
    setBusy(true);
    try {
      const r = await lookup({ data: { uid, region } });
      if (r.ok) { setFound(r); setNickname(r.nickname); setClanName(r.clan?.name ?? ""); setGuildId(r.clan?.guildId ?? ""); if (mode === "leader" && !r.clan?.isCaptain) setMode("member"); }
      else if (r.error === "uid_taken") toast.error(t("idUsed"));
      else if (r.error === "unavailable") { toast.error(t("ffUnavailable")); }
      else toast.error(ru ? "Аккаунт не найден. Проверь ID и регион." : "Contul nu a fost găsit. Verifică ID-ul și regiunea.");
    } catch { toast.error(t("error")); } finally { setBusy(false); }
  };

  useEffect(() => {
    if (userId) navigate({ to: next ?? "/", replace: true });
  }, [userId, next, navigate]);

  useEffect(() => {
    let active = true;
    void restoreSavedUid().then((s) => {
      if (!active || !s) return;
      setSavedUid(s);
      setUid(s);
      setTab("login");
    });
    if (takeRecoveryCodeIntent()) setTab("forgot");
    void signInFromDevice();
    return () => { active = false; };
  }, []);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const ok = await signInWithId(uid, pw);
    setBusy(false);
    if (!ok) {
      toast.error(t("wrongLogin"));
      const n = failures + 1;
      setFailures(n);
      if (loginHelpDue(n)) setHelp(true);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmed) { if (!found) void find(); return; }
    if (pw !== pw2) { toast.error(t("pwMismatch")); return; }
    if (!avatarChoice) { toast.error(ru ? "Выбери: девушка или парень." : "Alege: fată sau băiat."); return; }
    setBusy(true);
    try {
      const r = await register({ data: { uid, nickname, region, secret: pw, avatarChoice, clanName: mode === "leader" ? clanName : "", guildId: mode === "leader" ? guildId : "", leader: mode === "leader", requestJoin: false } });
      if (!r.ok) {
        toast.error(r.error === "not_captain" ? (ru ? "Только настоящий лидер может зарегистрировать клан. Выбери участника." : "Doar liderul real poate înregistra clanul. Alege membru.") : r.error === "unavailable" ? t("ffUnavailable") : r.error === "uid_taken" ? t("idUsed") : r.error === "clan_exists" ? t("clanExists") : r.error === "weak_password" ? t("weakPw") : t("invalid"));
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
    <div className="winter-auth-bar grid grid-cols-2 rounded-full border border-border bg-card p-1 text-sm font-semibold">
      {(["login", "register"] as const).map((m) => (
        <button key={m} type="button" onClick={() => setTab(m)} className={`rounded-full py-2 transition-colors ${tab === m ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>
          {m === "login" ? t("loginTab") : t("registerTab")}
        </button>
      ))}
    </div>
  );

  return (
    <div className="auth-layout flex min-h-dvh flex-col">
      <PageHeader />
      {tab === "login" && !userId && (
        <TempPasswordOffer uid={uid} onUse={(password) => {
          setPw(password);
          setBusy(true);
          void signInWithId(uid, password).then((ok) => { setBusy(false); if (!ok) toast.error(t("wrongLogin")); });
        }} />
      )}
      {help && tab === "login" && !userId && <LoginHelp uid={uid} onClose={() => { setHelp(false); setFailures(0); }} />}
      <main className="winter-auth flex flex-1 flex-col justify-center px-4 py-8">
        <div className="auth-window dl-intro-wrap">
          <div className="dl-intro">
            <div className="dl-intro-panel">
        {tab === "forgot" ? (
          <ForgotPassword initialUid={uid} onBack={() => setTab("login")} />
        ) : tab === "login" ? (
          <form onSubmit={login} className="glass-card space-y-3 p-5">
            <AuthTitle text={savedUid ? t("welcomeBack") : t("ffIdLogin")} />
            {tabs}
            {savedUid ? (
              <div className="winter-auth-bar flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-sm">
                <span>ID {savedUid}</span>
                <button type="button" className="text-xs text-secondary" onClick={() => { void forgetUid(); setSavedUid(null); setUid(""); }}>
                  {t("otherId")}
                </button>
              </div>
            ) : (
              <input className={field} inputMode="numeric" required minLength={5} placeholder={t("ffId")} value={uid} onChange={(e) => setUid(e.target.value.replace(/\D/g, ""))} />
            )}
            <input className={field} type="password" autoComplete="current-password" required minLength={6} placeholder={t("passwordPh")} value={pw} onChange={(e) => setPw(e.target.value)} autoFocus={!!savedUid} />
            <button className={btn} disabled={busy}>{busy ? t("loading") : t("enter")}</button>
            <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-sm text-secondary">
              <button type="button" onClick={() => setTab("forgot")}>
                {lang === "ru" ? "Забыли пароль?" : "Ai uitat parola?"}
              </button>
              <Link to="/suport" className="inline-flex items-center gap-1.5 font-semibold">
                <Headset className="h-4 w-4" />{lang === "ru" ? "Поддержка" : "Suport"}
              </Link>
            </div>
          </form>
        ) : (
          <form onSubmit={submit} className="glass-card space-y-3 p-5">
            <AuthTitle text={t("ffIdLogin")} />
            {tabs}
            <div className="winter-auth-bar grid grid-cols-2 rounded-full border border-border bg-card p-1 text-xs font-semibold">
              {(["member", "leader"] as const).map((m) => (
                <button key={m} type="button" disabled={m === "leader" && !!found && !found.clan?.isCaptain} onClick={() => setMode(m)} className={`rounded-full py-1.5 transition-colors ${mode === m ? "bg-secondary text-secondary-foreground" : "text-muted-foreground"}`}>
                  {m === "member" ? t("asPlayer") : t("asLeader")}
                </button>
              ))}
            </div>
            <fieldset disabled={busy} className="space-y-2">
              <legend className="mb-2 text-sm font-semibold">{ru ? "Девушка или парень?" : "Fată sau băiat?"}</legend>
              <div className="grid grid-cols-2 gap-3">
                {(["female", "male"] as const).map((choice) => (
                  <Button key={choice} type="button" variant="ghost" aria-pressed={avatarChoice === choice} onClick={() => setAvatarChoice(choice)} className="winter-avatar-choice h-auto min-w-0 flex-col gap-2 p-2">
                    <img src={defaultAvatarUrl(`default-avatar:${choice}`) ?? undefined} alt="" className="aspect-square w-full max-w-24 object-cover" />
                    <span>{choice === "female" ? (ru ? "Девушка" : "Fată") : (ru ? "Парень" : "Băiat")}</span>
                  </Button>
                ))}
              </div>
            </fieldset>
            <div className="grid grid-cols-3 gap-2">
              <select className={field} value={region} disabled={confirmed || busy} onChange={(e) => { setRegion(e.target.value); resetFound(); }} aria-label={t("region")}>
                {REGIONS.map((r) => <option key={r}>{r}</option>)}
              </select>
              <input className={`${field} col-span-2`} inputMode="numeric" required minLength={5} disabled={confirmed || busy} placeholder={t("ffId")} value={uid} onChange={(e) => { setUid(e.target.value.replace(/\D/g, "")); resetFound(); }} />
            </div>
            {!found && !confirmed && (
              <button type="button" className={btn} disabled={busy} onClick={find}>{busy ? t("loading") : ru ? "Найти аккаунт" : "Caută contul"}</button>
            )}
            {found && !confirmed && (
              <div className="space-y-3 rounded-xl border border-primary/60 bg-card p-4 text-center">
                <p className="text-xs text-muted-foreground">{ru ? "Это ты?" : "Acesta ești tu?"}</p>
                <p className="break-all text-lg font-semibold">{found.nickname}</p>
                <p className="text-xs text-muted-foreground">
                  {found.level != null && `${t("level")} ${found.level}`}{found.serverRegion && ` · ${found.serverRegion}`}
                </p>
                {(() => {
                  const f = (v: number | null | undefined) => (v == null ? "—" : v.toLocaleString("ro-RO"));
                  const kd = found.kills != null && found.games && found.wins != null && found.games - found.wins > 0 ? (found.kills / (found.games - found.wins)).toFixed(2) : "—";
                  const items: [string, string][] = [
                    ["LIKE", f(found.likes)],
                    [ru ? "Очки BR" : "Puncte BR", f(found.brPoints)],
                    [ru ? "Убийства" : "Kill-uri", f(found.kills)],
                    [ru ? "Матчи" : "Meciuri", f(found.games)],
                    [ru ? "Победы" : "Victorii", f(found.wins)],
                    ["K/D", kd],
                  ];
                  return (
                    <div className="grid grid-cols-3 gap-1.5">
                      {items.map(([l, v]) => (
                        <div key={l} className="rounded-lg border border-border bg-background/60 px-1 py-1.5">
                          <div className="font-display text-sm leading-tight">{v}</div>
                          <div className="text-[9px] uppercase tracking-wide text-muted-foreground">{l}</div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
                {found.seasonId != null && <p className="text-[10px] text-muted-foreground">{ru ? "Сезон" : "Sezon"} {found.seasonId}</p>}
                {found.clan && <p className="text-sm">{ru ? "Клан" : "Clan"}: <b className="text-primary">{found.clan.name}</b> · ID {found.clan.guildId}</p>}
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" className={btn} onClick={() => setConfirmed(true)}>{ru ? "Да, это я" : "Da, sunt eu"}</button>
                  <button type="button" className="rounded-full border border-border py-2 text-sm" onClick={() => { resetFound(); setUid(""); }}>{ru ? "Нет" : "Nu"}</button>
                </div>
              </div>
            )}
            {confirmed && (
              <>
                {found ? (
                  <div className="rounded-xl border border-border bg-card px-4 py-3 text-sm">
                    <p className="font-semibold">{found.nickname}</p>
                    {mode === "leader" && (found.clan
                      ? <p className="text-xs text-muted-foreground">{ru ? "Создаёшь клан" : "Creezi clanul"} <b className="text-primary">{found.clan.name}</b> · ID {found.clan.guildId}</p>
                      : <p className="text-xs text-gold">{ru ? "В игре ты не состоишь в клане." : "În joc nu faci parte dintr-un clan."}</p>)}
                    <p className="mt-1 text-xs text-muted-foreground">UID {uid}</p>
                    {found.clan && <p className="mt-1 text-xs text-muted-foreground">{ru ? "Клан" : "Clan"}: {found.clan.name} · Guild ID {found.clan.guildId}</p>}
                    {found.clan && !found.clan.isCaptain && <p className="mt-2 text-xs text-gold">{ru ? "Ты не лидер этого клана. Зарегистрируйся как участник." : "Nu ești liderul acestui clan. Înregistrează-te ca membru."}</p>}
                  </div>
                ) : manual && (
                  <>
                    <input className={field} required minLength={2} maxLength={30} placeholder={t("gameName")} value={nickname} onChange={(e) => setNickname(e.target.value)} />
                    {mode === "leader" && (
                      <>
                        <input className={field} required minLength={2} maxLength={40} placeholder={t("clanName")} value={clanName} onChange={(e) => setClanName(e.target.value)} />
                        <input className={field} inputMode="numeric" placeholder={t("gameClanId")} value={guildId} onChange={(e) => setGuildId(e.target.value.replace(/\D/g, ""))} />
                      </>
                    )}
                  </>
                )}
                <input className={field} type="password" autoComplete="new-password" required minLength={6} maxLength={72} placeholder={t("passwordPh")} value={pw} onChange={(e) => setPw(e.target.value)} />
                <input className={field} type="password" autoComplete="new-password" required minLength={6} maxLength={72} placeholder={t("password2Ph")} value={pw2} onChange={(e) => setPw2(e.target.value)} />
                <button className={btn} disabled={busy || !avatarChoice || (mode === "leader" && !found?.clan?.isCaptain)}>{busy ? t("loading") : t("enter")}</button>
                <button type="button" className="w-full text-center text-xs text-secondary" onClick={resetFound}>{ru ? "Изменить ID" : "Schimbă ID-ul"}</button>
              </>
            )}
            <p className="text-center text-xs text-muted-foreground">{t("pwNote")}</p>
            <p className="text-center text-xs text-muted-foreground">{t("noGarena")}</p>
          </form>
        )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
