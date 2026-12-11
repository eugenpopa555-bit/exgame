import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, ArrowUp, ScanSearch } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { createWar } from "@/lib/exg.functions";
import { RosterPicker } from "./KwRoster";
import { KwOpenCard, errText, useKw } from "./KwSection";
import { splitOwnFirst } from "@/lib/kw-entry";

const FORMATS = ["1v1", "2v2", "4v4", "6v6"] as const;
const SCAN_MS = 1800;

function KwPage({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="min-h-dvh pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      <header className="sticky top-0 z-30 flex items-center gap-3 bg-background/85 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur">
        <Link to="/" aria-label={t("back")} className="soft-icon"><ArrowLeft className="h-5 w-5" /></Link>
        <h1 className="min-w-0 truncate text-lg uppercase">{title}</h1>
      </header>
      <main className="space-y-4 px-4 pt-2">{children}</main>
    </div>
  );
}

function ClanNeeded() {
  const { t } = useI18n();
  const { userId, memberClan } = useKw();
  if (!userId) return <Link to="/auth" search={{ next: "/" }} className="soft-card soft-in block p-5 text-center text-sm text-primary">{t("signInFirst")}</Link>;
  if (!memberClan) return <p className="soft-card soft-in p-5 text-center text-sm text-muted-foreground">{t("kwMemberOnly")}</p>;
  return null;
}

/** Full page for posting a global KW request. */
export function KwRequestPage() {
  const { t } = useI18n();
  const nav = useNavigate();
  const { memberClan } = useKw();
  const create = useServerFn(createWar);
  const [rules, setRules] = useState("");
  const [format, setFormat] = useState<string>("4v4");
  const [players, setPlayers] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [left, right] = format.split("v");

  const submit = async () => {
    setBusy(true);
    try {
      const r = await create({ data: { toClanId: null, rules, format, players } });
      if (!r.ok) toast.error(r.error === "rules" ? t("kwRules") : errText(t, r.error));
      else {
        toast.success(r.awaiting ? t("kwMemberSent") : t("inviteSent"));
        void nav({ to: "/" });
      }
    } catch {
      toast.error(t("error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KwPage title={t("kwRequest")}>
      <p className="soft-in text-center font-display text-4xl italic tracking-wider text-glow">
        <span className="text-primary">{left}</span> VS <span className="text-secondary">{right}</span>
      </p>
      <ClanNeeded />
      {memberClan && (
        <>
          <div className="soft-in soft-segment" role="radiogroup" style={{ ["--i" as string]: 1 }}>
            {FORMATS.map((f) => (
              <button key={f} type="button" role="radio" aria-checked={format === f} onClick={() => { setFormat(f); setPlayers([]); }} className="soft-segment-item">
                {f}
              </button>
            ))}
          </div>
          <div className="soft-in soft-card p-4" style={{ ["--i" as string]: 2 }}>
            <RosterPicker size={Number(left)} clanId={memberClan.id} value={players} onChange={setPlayers} />
          </div>
          <div className="soft-in soft-composer" style={{ ["--i" as string]: 3 }}>
            <textarea className="soft-composer-input min-h-32" maxLength={1500} placeholder={t("kwRules")} value={rules} onChange={(e) => setRules(e.target.value)} />
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-muted-foreground">{rules.length}/1500</span>
              <button type="button" className="soft-send" disabled={busy} onClick={submit} aria-label={t("kwSendGlobal")}><ArrowUp className="h-6 w-6" /></button>
            </div>
          </div>
          <button type="button" className="soft-in soft-pill soft-pill-primary w-full" style={{ ["--i" as string]: 4 }} disabled={busy} onClick={submit}>
            {busy ? t("loading") : t("kwSendGlobal")}
          </button>
        </>
      )}
    </KwPage>
  );
}

/** Full page for finding clans that posted an open KW request. */
export function KwSearchPage() {
  const { t, lang } = useI18n();
  const { memberClan, clanById, open } = useKw();
  const [q, setQ] = useState("");
  const [applied, setApplied] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);

  // Search only among clans that posted an open KW request.
  const results = applied === null ? [] : open.filter((w) => {
    if (w.from_clan_id === memberClan?.id) return false;
    const c = clanById.get(w.from_clan_id);
    return !applied || (c?.name ?? "").toLowerCase().includes(applied.toLowerCase()) || (c?.guild_id ?? "").includes(applied);
  });

  const run = (term: string) => {
    if (progress !== null) return;
    setApplied(null);
    setProgress(0);
    const start = Date.now();
    const tick = () => {
      const p = Math.min(100, Math.round(((Date.now() - start) / SCAN_MS) * 100));
      setProgress(p);
      if (p < 100) requestAnimationFrame(tick);
      else setTimeout(() => { setProgress(null); setApplied(term.trim()); }, 250);
    };
    requestAnimationFrame(tick);
  };
  const scanLabel = lang === "ru" ? "Сканировать и найти KW автоматически" : "Scanează și găsește KW automat";

  return (
    <KwPage title={t("kwSearch")}>
      <p className="soft-in px-1 text-sm text-muted-foreground">{t("kwSearchOnlyReq")}</p>
      <form className="soft-in soft-composer" style={{ ["--i" as string]: 1 }} onSubmit={(e) => { e.preventDefault(); run(q); }}>
        <input className="soft-composer-input" enterKeyHint="search" placeholder={t("kwSearchPh")} value={q} onChange={(e) => { setQ(e.target.value); setApplied(null); }} />
        <div className="flex items-center justify-end gap-3">
          <button type="button" className="soft-scan" disabled={progress !== null} onClick={() => { setQ(""); run(""); }}>
            <ScanSearch className="h-5 w-5 shrink-0" aria-hidden /> <span className="truncate">{scanLabel}</span>
          </button>
          <button type="submit" className="soft-send" disabled={progress !== null} aria-label={t("kwSearch")}><ArrowUp className="h-6 w-6" /></button>
        </div>
      </form>

      {progress !== null && (
        <div className="soft-card soft-in space-y-3 p-5" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <div className="soft-radar" aria-hidden><ScanSearch className="h-7 w-7" /></div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-gradient-to-r from-primary to-secondary transition-[width] duration-100" style={{ width: `${progress}%` }} />
          </div>
          <p className="text-center text-xs font-semibold text-muted-foreground">{t("kwSearching")} {progress}%</p>
        </div>
      )}

      {applied !== null && (
        <section className="space-y-3">
          <p className={`soft-in text-center text-sm font-semibold ${results.length ? "text-primary" : "text-muted-foreground"}`}>
            {results.length ? `${t("kwFound")} (${results.length})` : t("kwNoneFound")}
          </p>
          <ul className="space-y-3">
            {results.map((w, n) => <li key={w.id} className="soft-in" style={{ ["--i" as string]: n + 1 }}><KwOpenCard war={w} /></li>)}
          </ul>
        </section>
      )}
    </KwPage>
  );
}

/** Fades a request card in when it scrolls into view; `fresh` adds a glow for a clan that just posted. */
function KwReveal({ fresh, children }: { fresh: boolean; children: ReactNode }) {
  const ref = useRef<HTMLLIElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setShown(true); return; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setShown(true); io.disconnect(); }
    }, { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <li ref={ref} className="kw-reveal" data-shown={shown} data-fresh={fresh}>{children}</li>;
}

/** Own page for the open KW requests: the caller's clan request first, the others below. */
export function KwOpenPage() {
  const { t, lang } = useI18n();
  const { open, memberClan, loaded } = useKw();
  const { own, others } = splitOwnFirst(open, memberClan?.id ?? null);
  const L = (ro: string, ru: string) => (lang === "ru" ? ru : ro);
  // Requests present when the page opened are not "new"; ones arriving later glow once.
  const seen = useRef<Set<string> | null>(null);
  if (loaded && !seen.current) seen.current = new Set(open.map((w) => w.id));
  const fresh = (id: string) => !!seen.current && !seen.current.has(id);
  return (
    <KwPage title={t("kwOpen")}>
      {own.length > 0 && (
        <section className="space-y-2">
          <h2 className="soft-in px-1 text-sm font-semibold uppercase tracking-wider text-primary">{L("Cererea ta", "Ваш запрос")}</h2>
          <ul className="space-y-3">{own.map((w) => <KwReveal key={w.id} fresh={fresh(w.id)}><KwOpenCard war={w} /></KwReveal>)}</ul>
        </section>
      )}
      <section className="space-y-2">
        {own.length > 0 && <h2 className="soft-in px-1 text-sm font-semibold uppercase tracking-wider text-secondary">{L("Alte cereri", "Другие запросы")}</h2>}
        {others.length ? (
          <ul className="space-y-3">{others.map((w) => <KwReveal key={w.id} fresh={fresh(w.id)}><KwOpenCard war={w} /></KwReveal>)}</ul>
        ) : (
          <p className="soft-in soft-card p-5 text-center text-sm text-muted-foreground">{own.length ? L("Nu sunt alte cereri deschise acum.", "Других открытых запросов сейчас нет.") : t("kwNoOpen")}</p>
        )}
      </section>
    </KwPage>
  );
}
