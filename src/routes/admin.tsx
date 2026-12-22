import { MaintenanceAdmin } from '@/components/exg/Maintenance';
import { GuestTranslateAdmin } from '@/components/exg/GuestTranslateAdmin';
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { verifyAdminCode } from "@/lib/admin-code.functions";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useI18n, type Key } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { ApkAdmin } from '@/components/exg/ApkAdmin';
import { fmtDate, readSettings } from "@/lib/data";
import { checkedRead } from '@/lib/checked-read';
import { ReadFailure } from '@/components/exg/ReadFailure';
import {
  adminBanUser,
  adminDecideReset,
  adminListResets,
  adminDeleteUser,
  adminConfirmWinner,
  adminSaveRound,
  adminSaveSettings,
  adminSetSeason,
  adminSetHero,
  adminSetClanStatus,
  adminSetWinnerStatus,
  adminSyncClan,
} from "@/lib/exg.functions";
import { Brand, LangSwitch } from "@/components/exg/AppFrame";
import { btnGhost, btnSm, field } from "@/components/exg/ui";
import { SponsorsAdmin } from "@/components/exg/SponsorsAdmin";
import { SupportAdmin } from "@/components/exg/SupportAdmin";
import { TempPasswordAdmin } from "@/components/exg/TempPasswordAdmin";
import { ShopAdmin } from "@/components/exg/ShopAdmin";
import { PurchaseHistory } from '@/components/exg/PurchaseHistory';
import { GameScheduleAdmin } from "@/components/exg/GameScheduleAdmin";
import { WheelAdmin } from '@/components/exg/WheelAdmin';
import { SocialModeration } from '@/components/exg/SocialModeration';
import { ChatReportsAdmin } from '@/components/exg/ChatReports';
import { prepareImage, uploadImage, useSignedUrl } from "@/lib/storage";
import { sendGlobalPhoneNotification } from "@/lib/push.functions";
import { Button } from "@/components/ui/button";
import { Send, ImagePlus, X, ExternalLink } from "lucide-react";
import { announcementInput, announcementLink, normalizeAnnouncementUrl } from "@/lib/announcements";
import { Switch } from '@/components/ui/switch';
import { useSettings } from '@/lib/data';
import { winterEnabled } from '@/lib/season';
import { ActivityAdmin } from '@/components/exg/ActivityCalendar';
import { GamePrizesAdmin } from '@/components/exg/GamePrizesAdmin';
import { WalletAuditAdmin } from '@/components/exg/WalletAuditAdmin';
import { PerformanceAdmin } from "@/components/exg/PerformanceAdmin";
import { FfKeysAdmin } from '@/components/exg/FfKeysAdmin';
import { SearchAdmin } from '@/components/exg/SearchAdmin';
import { MediaServiceAdmin } from '@/components/exg/MediaServiceAdmin';
import { TelegramGreetingAdmin } from '@/components/exg/TelegramGreetingAdmin';
import { AiCreditAdmin } from '@/components/exg/AiCreditAdmin';
import { AdsAdmin } from '@/components/exg/AdsAdmin';
import { FeedbackAdmin } from '@/components/exg/FeedbackAdmin';
import { EntrySpinAdmin } from '@/components/exg/EntrySpinAdmin';
import { EntryReplayAdmin } from '@/components/exg/EntryReplayAdmin';
import { TicketCubeAdmin } from '@/components/exg/TicketCubeAdmin';
import { OutfitSpinAdmin } from '@/components/exg/OutfitSpinAdmin';
import { CardChestAdmin } from '@/components/exg/CardChestAdmin';
import { ReactionTrainingAdmin } from '@/components/exg/ReactionTraining';
import { MissionsAdmin } from '@/components/exg/Missions';

export const Route = createFileRoute("/admin")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Panou administrator — EX GAMING" },
      { name: "description", content: "Administrarea clanurilor, rundelor, premiilor și moderarea EX GAMING." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Panou administrator — EX GAMING" },
      { property: "og:description", content: "Administrarea clanurilor, rundelor, premiilor și moderarea EX GAMING." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Admin,
});

const TABS = ["admin_hero", "admin_notifications", "admin_apps", "admin_round", "admin_winners", "admin_users", "admin_resets", "admin_support", "admin_reports", "admin_rules", "admin_logs", "admin_sponsors", "admin_shop", "admin_transactions", "admin_games", "admin_prizes", "admin_activity", "admin_ffkeys", "admin_perf", "admin_apk"] as const;

function Admin() {
  const { t, lang } = useI18n();
  const { ready, isAdmin, userId } = useAuth();
  const [unlocked, setUnlocked] = useState(false);
  useEffect(() => setUnlocked(!!userId && sessionStorage.getItem("exg-admin-ok") === userId), [userId]);
  const [tab, setTab] = useState<(typeof TABS)[number]>("admin_hero");
  return (
    <div className="px-4 pb-10">
      <header className="relative flex items-center justify-between py-3">
        <Link to="/">
          <Brand />
        </Link>
        <LangSwitch />
      </header>
      {!ready ? null : !userId ? (
        <Link to="/auth" search={{ next: "/admin" }} className="glass-card block p-6 text-center text-primary">{t("signInFirst")}</Link>
      ) : !isAdmin || !unlocked ? (
        <AdminCodeGate onOk={() => { sessionStorage.setItem("exg-admin-ok", userId); setUnlocked(true); }} />
      ) : (
        <>
          <h1 className="mb-3 text-2xl">{t("adminPanel")}</h1>
          <Link to="/admin/exai" className="glass-card mb-3 block p-3 text-center text-sm font-semibold text-primary">{lang === "ru" ? "Открыть админ EX AI" : "Deschide Admin EX AI"}</Link>
          <MaintenanceAdmin />
          <SeasonControl />
          <AiCreditAdmin />
          <GuestTranslateAdmin />
          <AdsAdmin />
          <EntryReplayAdmin />
          <EntrySpinAdmin />
          <TicketCubeAdmin />
          <OutfitSpinAdmin />
          <CardChestAdmin />
          <ReactionTrainingAdmin />
          <MissionsAdmin />
          <FeedbackAdmin />
          <nav className="mb-4 flex gap-2 overflow-x-auto pb-1">
            {TABS.map((k) => (
              <button key={k} onClick={() => setTab(k)} className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${tab === k ? "bg-primary text-primary-foreground" : "border border-border"}`}>
                {k === 'admin_apk' ? (lang === 'ru' ? 'Приложение APK' : 'Aplicația APK') : k === 'admin_support' ? (lang === 'ru' ? 'Поддержка' : 'Suport') : k === 'admin_perf' ? (lang === 'ru' ? 'Производительность' : 'Performanță') : k === 'admin_ffkeys' ? (lang === 'ru' ? 'Ключи Free Fire' : 'Chei Free Fire') : k === 'admin_prizes' ? (lang === 'ru' ? 'Победители игр' : 'Câștigători jocuri') : k === 'admin_activity' ? (lang === 'ru' ? 'Календарь · Запросы' : 'Calendar · Revendicări') : k === 'admin_transactions' ? (lang === 'ru' ? 'Транзакции Xsolla' : 'Tranzacții Xsolla') : k === "admin_notifications" ? (lang === "ru" ? "Уведомления" : "Notificări") : k === "admin_sponsors" ? (lang === "ru" ? "Информация" : "Informații") : t(k as Key)}
              </button>
            ))}
          </nav>
          <AdminReadErrors />
          {tab === "admin_hero" && <HeroTab />}
          {tab === "admin_notifications" && <><TelegramGreetingAdmin /><AnnouncementsTab /></>}
          {tab === "admin_apps" && <ClansTab />}
          {tab === "admin_round" && <RoundTab />}
          {tab === "admin_winners" && <WinnersTab />}
          {tab === "admin_users" && <UsersTab />}
          {tab === "admin_resets" && <><TempPasswordAdmin /><ResetsTab /></>}
          {tab === 'admin_support' && <SupportAdmin />}
          {tab === 'admin_apk' && <ApkAdmin />}
          {tab === "admin_reports" && <><ChatReportsAdmin /><SocialModeration /><ReportsTab /></>}
          {tab === "admin_rules" && <RulesTab />}
          {tab === "admin_logs" && <LogsTab />}
          {tab === "admin_sponsors" && <SponsorsAdmin />}
          {tab === "admin_shop" && <ShopAdmin />}
          {tab === 'admin_transactions' && <PurchaseHistory admin />}
          {tab === "admin_games" && <><WheelAdmin /><GameScheduleAdmin /></>}
          {tab === 'admin_activity' && <ActivityAdmin />}
          {tab === 'admin_prizes' && <><WalletAuditAdmin /><GamePrizesAdmin /></>}
          {tab === 'admin_ffkeys' && <><FfKeysAdmin /><SearchAdmin /></>}
          {tab === 'admin_perf' && <><PerformanceAdmin /><MediaServiceAdmin /></>}
        </>
      )}
    </div>
  );
}

function AdminReadErrors() {
  const client = useQueryClient();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const update = () => setFailed(client.getQueryCache().findAll().some(query => query.getObserversCount() > 0 && query.state.status === 'error' && (String(query.queryKey[0]).startsWith('admin-') || query.queryKey[0] === 'settings')));
    update();
    return client.getQueryCache().subscribe(update);
  }, [client]);
  return failed ? <ReadFailure onRetry={() => client.refetchQueries({ type: 'active', predicate: query => String(query.queryKey[0]).startsWith('admin-') || query.queryKey[0] === 'settings' })}/> : null;
}

function SeasonControl() {
  const { lang } = useI18n();
  const { data, isLoading } = useSettings();
  const save = useServerFn(adminSetSeason);
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const winter = winterEnabled(data);
  return <section className="mb-6 space-y-3 border-y border-border py-5">
    <h2 className="text-xl">{lang === 'ru' ? 'Внешний вид приложения' : 'Aspectul aplicației'}</h2>
    <div className="flex items-center justify-between gap-4">
    <label htmlFor="global-winter" className="font-semibold">{lang === 'ru' ? 'Зимние эффекты' : 'Efecte de iarnă'} <span className="text-sm text-muted-foreground">· {winter ? (lang === 'ru' ? 'Зима' : 'Iarnă') : (lang === 'ru' ? 'Обычный' : 'Normal')}</span></label>
    <Switch id="global-winter" checked={winter} disabled={busy || isLoading || !data} onCheckedChange={async enabled => {
      setBusy(true);
      try {
        const saved = await save({ data: { enabled } });
        client.setQueryData(['settings'], { ...data, ...saved });
        await client.invalidateQueries({ queryKey: ['settings'] });
        toast.success(lang === 'ru' ? 'Стиль сохранён для всех' : 'Aspect salvat pentru toți');
      } catch { toast.error(lang === 'ru' ? 'Не удалось сохранить' : 'Nu s-a putut salva'); }
      finally { setBusy(false); }
    }} />
    </div>
    <p className="text-sm text-muted-foreground">{lang === 'ru' ? 'Выключено: обычный вид для всех, без снега, льда и зимней музыки.' : 'Oprit: aspect normal pentru toți, fără zăpadă, gheață și muzică de iarnă.'}</p>
  </section>;
}

function ClansTab() {
  const { t, lang } = useI18n();
  const setStatus = useServerFn(adminSetClanStatus);
  const sync = useServerFn(adminSyncClan);
  const q = useQuery({ queryKey: ["admin-clans"], queryFn: async () => (await checkedRead(supabase.from("clans").select("*").order("created_at", { ascending: false }).limit(200))) ?? [] });
  const leaders = useQuery({
    queryKey: ["admin-leaders", q.data?.length],
    enabled: !!q.data,
    queryFn: async () => {
      const ids = (q.data ?? []).map((c) => c.leader_id);
      return ids.length ? ((await checkedRead(supabase.from("profiles").select("id, ff_nickname, ff_uid, ff_region").in("id", ids))) ?? []) : [];
    },
  });
  const run = async (p: Promise<unknown>) => {
    try {
      await p;
      toast.success(t("saved"));
      q.refetch();
    } catch {
      toast.error(t("error"));
    }
  };
  return (
    <div className="space-y-3">
      {(q.data ?? []).map((c) => {
        const l = leaders.data?.find((x) => x.id === c.leader_id);
        return (
          <div key={c.id} className="glass-card space-y-2 p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">
                {c.name ?? t("unnamed")} <span className="text-muted-foreground">· {c.region} {c.guild_id}</span>
              </p>
              <span className="rounded-full border border-border px-2 py-0.5 text-xs">{t(`status_${c.status}` as Key)}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {t("leader")}: {l?.ff_nickname ?? "—"} (UID {l?.ff_uid ?? "—"}) · captainId {c.captain_id ?? "—"} ·{" "}
              {c.captain_match == null ? "?" : c.captain_match ? t("captainMatch") : t("captainNoMatch")}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("apiState")}: {c.api_status} · {fmtDate(c.api_checked_at, lang)} · {t("level")} {c.level ?? "—"} · {c.member_num ?? "—"}/{c.capacity ?? "—"}
            </p>
            {c.leader_note && <p className="text-xs italic">“{c.leader_note}”</p>}
            <div className="flex flex-wrap gap-2">
              {c.status !== "approved" && (
                <button className={btnSm} onClick={() => run(setStatus({ data: { clanId: c.id, status: "approved" } }))}>
                  {t("approve")}
                </button>
              )}
              {c.status === "pending" && (
                <button className={btnGhost} onClick={() => run(setStatus({ data: { clanId: c.id, status: "rejected" } }))}>
                  {t("reject")}
                </button>
              )}
              {c.status === "approved" && (
                <button className={btnGhost} onClick={() => run(setStatus({ data: { clanId: c.id, status: "suspended" } }))}>
                  {t("suspend")}
                </button>
              )}
              <button className={btnGhost} onClick={() => run(sync({ data: { clanId: c.id } }))}>
                {t("sync")}
              </button>
            </div>
          </div>
        );
      })}
      {q.data?.length === 0 && <p className="text-sm text-muted-foreground">{t("empty")}</p>}
    </div>
  );
}

const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

function RoundTab() {
  const { t, lang } = useI18n();
  const save = useServerFn(adminSaveRound);
  type RoundForm = { id?: string | undefined; title_ro: string; title_ru: string; prize_diamonds: number; starts_at: string; ends_at: string; timezone: string; status: string };
  const q = useQuery({ queryKey: ["admin-rounds"], queryFn: async () => (await checkedRead(supabase.from("rounds").select("*").order("starts_at", { ascending: false }).limit(10))) ?? [] });
  const empty: RoundForm = { id: undefined, title_ro: "Premiul săptămânii", title_ru: "Приз недели", prize_diamonds: 1000, starts_at: "", ends_at: "", timezone: "Europe/Chisinau", status: "active" };
  const [f, setF] = useState(empty);
  const set = (k: keyof typeof f, v: string | number) => setF((x) => ({ ...x, [k]: v }));
  return (
    <div className="space-y-4">
      <form
        className="glass-card grid gap-2 p-4 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const { id: rid, ...rest } = f;
          const r = await save({ data: { ...rest, ...(rid ? { id: rid } : {}), starts_at: new Date(f.starts_at).toISOString(), ends_at: new Date(f.ends_at).toISOString() } }).catch(() => null);
          if (!r?.ok) { toast.error(t("invalid")); return; }
          toast.success(t("saved"));
          setF(empty);
          q.refetch();
        }}
      >
        <label className="text-xs">
          {t("titleRo")}
          <input className={field} value={f.title_ro} onChange={(e) => set("title_ro", e.target.value)} required />
        </label>
        <label className="text-xs">
          {t("titleRu")}
          <input className={field} value={f.title_ru} onChange={(e) => set("title_ru", e.target.value)} required />
        </label>
        <label className="text-xs">
          {t("diamonds")}
          <input className={field} type="number" min={1} value={f.prize_diamonds} onChange={(e) => set("prize_diamonds", Number(e.target.value))} required />
        </label>
        <label className="text-xs">
          {t("timezone")}
          <input className={field} value={f.timezone} onChange={(e) => set("timezone", e.target.value)} />
        </label>
        <label className="text-xs">
          {t("start")}
          <input className={field} type="datetime-local" value={f.starts_at} onChange={(e) => set("starts_at", e.target.value)} required />
        </label>
        <label className="text-xs">
          {t("end")}
          <input className={field} type="datetime-local" value={f.ends_at} onChange={(e) => set("ends_at", e.target.value)} required />
        </label>
        <label className="text-xs">
          {t("status")}
          <select className={field} value={f.status} onChange={(e) => set("status", e.target.value)}>
            {["active", "stopped", "ended"].map((s) => (
              <option key={s} value={s}>
                {t(`round_${s}` as Key)}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end gap-2">
          <button className={btnSm}>{f.id ? t("save") : t("newRound")}</button>
          {f.id && (
            <button type="button" className={btnGhost} onClick={() => setF(empty)}>
              {t("cancel")}
            </button>
          )}
        </div>
        <p className="text-[11px] text-muted-foreground sm:col-span-2">Ora introdusă este ora dispozitivului tău; se salvează pe server în UTC.</p>
      </form>
      {(q.data ?? []).map((r) => (
        <div key={r.id} className="glass-card flex items-center justify-between gap-2 p-3 text-sm">
          <div>
            <p className="font-semibold">
              {lang === "ru" ? r.title_ru : r.title_ro} · {r.prize_diamonds} 💎
            </p>
            <p className="text-xs text-muted-foreground">
              {fmtDate(r.starts_at, lang)} → {fmtDate(r.ends_at, lang)} · {t(`round_${r.status}` as Key)}
            </p>
          </div>
          <button className={btnGhost} onClick={() => setF({ ...r, starts_at: toLocalInput(r.starts_at), ends_at: toLocalInput(r.ends_at) })}>
            {t("edit")}
          </button>
        </div>
      ))}
    </div>
  );
}

function WinnersTab() {
  const { t, lang } = useI18n();
  const confirm = useServerFn(adminConfirmWinner);
  const setStatus = useServerFn(adminSetWinnerStatus);
  const rounds = useQuery({ queryKey: ["admin-rounds"], queryFn: async () => (await checkedRead(supabase.from("rounds").select("*").order("starts_at", { ascending: false }).limit(10))) ?? [] });
  const clans = useQuery({ queryKey: ["admin-approved"], queryFn: async () => (await checkedRead(supabase.from("clans").select("id, name, points, points_status").eq("status", "approved").order("points", { ascending: false, nullsFirst: false }).limit(200))) ?? [] });
  const winners = useQuery({ queryKey: ["admin-winners"], queryFn: async () => (await checkedRead(supabase.from("winners").select("*, clan:clans(name)").order("created_at", { ascending: false }).limit(200))) ?? [] });
  const [roundId, setRoundId] = useState("");
  const [clanId, setClanId] = useState("");
  return (
    <div className="space-y-4">
      <div className="glass-card grid gap-2 p-4">
        <select className={field} value={roundId} onChange={(e) => setRoundId(e.target.value)}>
          <option value="">— {t("admin_round")} —</option>
          {(rounds.data ?? []).map((r) => (
            <option key={r.id} value={r.id}>
              {(lang === "ru" ? r.title_ru : r.title_ro) + " · " + fmtDate(r.ends_at, lang)}
            </option>
          ))}
        </select>
        <select className={field} value={clanId} onChange={(e) => setClanId(e.target.value)}>
          <option value="">— {t("clans")} —</option>
          {(clans.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {(c.name ?? c.id) + " · " + (c.points_status === "verified" && c.points != null ? c.points : t("pointsUnavailable"))}
            </option>
          ))}
        </select>
        <button
          className={btnSm}
          disabled={!roundId || !clanId}
          onClick={async () => {
            const r = await confirm({ data: { roundId, clanId } }).catch(() => null);
            if (!r?.ok) { toast.error(t("error")); return; }
            toast.success(t("saved"));
            winners.refetch();
          }}
        >
          {t("confirmWinner")}
        </button>
      </div>
      {(winners.data ?? []).map((w) => (
        <div key={w.id} className="glass-card flex items-center justify-between gap-2 p-3 text-sm">
          <div>
            <p className="font-semibold">{w.clan?.name ?? "—"}</p>
            <p className="text-xs text-muted-foreground">
              {w.prize_diamonds} 💎 · {w.points ?? "—"} · {t(`status_${w.status}` as Key)}
            </p>
          </div>
          {w.status !== "delivered" && (
            <button className={btnGhost} onClick={() => setStatus({ data: { id: w.id, status: "delivered" } }).then(() => winners.refetch())}>
              {t("markDelivered")}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function UsersTab() {
  const { t } = useI18n();
  const ban = useServerFn(adminBanUser);
  const del = useServerFn(adminDeleteUser);
  const q = useQuery({ queryKey: ["admin-users"], queryFn: async () => (await checkedRead(supabase.from("profiles").select("*").order("created_at", { ascending: false }).limit(200))) ?? [] });
  return (
    <div className="glass-card divide-y divide-border">
      {(q.data ?? []).map((p) => (
        <div key={p.id} className="flex items-center justify-between gap-2 px-4 py-3 text-sm">
          <div className="min-w-0 flex-1">
            <p className="truncate">{p.ff_nickname ?? "—"}</p>
            <p className="text-xs text-muted-foreground">
              UID {p.ff_uid ?? "—"} {p.ff_region} · {p.ff_status}
            </p>
          </div>
          <button className={btnGhost} onClick={() => ban({ data: { userId: p.id, banned: !p.banned } }).then(() => q.refetch(), () => toast.error(t("error")))}>
            {p.banned ? t("unban") : t("ban")}
          </button>
          <button
            className={`${btnGhost} text-destructive`}
            onClick={() => {
              if (!confirm(t("confirmDelete"))) return;
              del({ data: { userId: p.id } }).then((r) => { if (r.ok) q.refetch(); else toast.error(t("error")); }, () => toast.error(t("error")));
            }}
          >
            {t("deleteAccount")}
          </button>
        </div>
      ))}
    </div>
  );
}

function ReportsTab() {
  const { t, lang } = useI18n();
  const q = useQuery({
    queryKey: ["admin-reports"],
    queryFn: async () => (await checkedRead(supabase.from("message_reports").select("*, message:messages(id, body, deleted, clan_id, user_id)").eq("resolved", false).order("created_at", { ascending: false }).limit(100))) ?? [],
  });
  return (
    <div className="space-y-2">
      {(q.data ?? []).map((r) => (
        <div key={r.id} className="glass-card space-y-2 p-3 text-sm">
          <p>{r.message?.deleted ? <i>{t("deletedMsg")}</i> : (r.message?.body ?? t("photo"))}</p>
          <p className="text-xs text-muted-foreground">{fmtDate(r.created_at, lang)}</p>
          <div className="flex gap-2">
            {r.message && !r.message.deleted && (
              <button className={btnSm} onClick={() => supabase.from("messages").update({ deleted: true }).eq("id", r.message!.id).then(() => q.refetch())}>
                {t("delete")}
              </button>
            )}
            <button className={btnGhost} onClick={() => supabase.from("message_reports").update({ resolved: true }).eq("id", r.id).then(() => q.refetch())}>
              {t("resolve")}
            </button>
          </div>
        </div>
      ))}
      {q.data?.length === 0 && <p className="text-sm text-muted-foreground">{t("empty")}</p>}
    </div>
  );
}

function HeroTab() {
  const { t } = useI18n();
  const setHero = useServerFn(adminSetHero);
  const q = useQuery({ queryKey: ["settings"], queryFn: readSettings });
  const url = useSignedUrl("site-media", q.data?.hero_image_path);
  const [busy, setBusy] = useState(false);
  const onFile = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const blob = await prepareImage(file, 10, 1920);
      if (!blob) throw new Error("bad");
      const bmp = await createImageBitmap(blob);
      const path = await uploadImage("site-media", "hero", blob);
      if (!path) throw new Error("upload");
      const r = await setHero({ data: { path, width: bmp.width, height: bmp.height } });
      if (!r.ok) throw new Error("save");
      toast.success(t("saved"));
      q.refetch();
    } catch {
      toast.error(t("error"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="glass-card space-y-3 p-4">
      <p className="text-xs text-muted-foreground">{t("heroHint")}</p>
      {url ? <img src={url} alt="" className="block h-auto w-full max-w-xl rounded-xl border border-border" /> : <p className="text-sm">{t("heroNone")}</p>}
      <div className="flex flex-wrap gap-2">
        <label className={`${btnSm} cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>
          {busy ? "…" : t("heroUpload")}
          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
        {q.data?.hero_image_path && (
          <button
            className={btnGhost}
            onClick={async () => {
              await setHero({ data: { path: null } });
              toast.success(t("saved"));
              q.refetch();
            }}
          >
            {t("heroRemove")}
          </button>
        )}
      </div>
    </div>
  );
}

function AnnouncementsTab() {
  const { t, lang } = useI18n();
  const send = useServerFn(sendGlobalPhoneNotification);
  const [message, setMessage] = useState({ ro: '', ru: '' });
  const [link, setLink] = useState({ linkLabel: '', linkUrl: '' });
  const previewLink = announcementLink(link.linkLabel, link.linkUrl);
  const [imagePath, setImagePath] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const photo = useSignedUrl('site-media', imagePath);
  const [sending, setSending] = useState(false);
  const [recipients, setRecipients] = useState<number | null>(null);
  return <form className="space-y-4" onSubmit={async e => {
    e.preventDefault();
    const parsed = announcementInput.safeParse({ ...message, ...link });
    if (!parsed.success || sending) return;
    setSending(true);
    try {
      const result = await send({ data: { ...parsed.data, imagePath } });
      setRecipients(result.recipients);
      setMessage({ ro: '', ru: '' });
      setLink({ linkLabel: '', linkUrl: '' });
      setImagePath(null);
      toast.success(lang === 'ru' ? 'Уведомление отправлено' : 'Notificarea a fost trimisă');
    } catch { toast.error(t('error')); }
    finally { setSending(false); }
  }}>
    <h2 className="text-xl">{lang === 'ru' ? 'Новое уведомление' : 'Notificare nouă'}</h2>
    <label className="block text-sm">{t('annRo')}<textarea className={field} rows={4} maxLength={500} value={message.ro} onChange={e => setMessage({ ...message, ro: e.target.value })} /></label>
    <label className="block text-sm">{t('annRu')}<textarea className={field} rows={4} maxLength={500} value={message.ru} onChange={e => setMessage({ ...message, ru: e.target.value })} /></label>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block text-sm">{lang === 'ru' ? 'Текст ссылки (необязательно)' : 'Textul linkului (opțional)'}<input className={field} maxLength={60} placeholder="TikTok / YouTube / Instagram / Telegram" disabled={sending} value={link.linkLabel} onChange={e => setLink({ ...link, linkLabel: e.target.value })} /></label>
      <label className="block text-sm">{lang === 'ru' ? 'Адрес ссылки' : 'Adresa linkului'}<input className={field} type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" maxLength={2048} placeholder="www.tiktok.com/@…" disabled={sending} value={link.linkUrl} onChange={e => setLink({ ...link, linkUrl: e.target.value })} onBlur={() => setLink(current => ({ ...current, linkUrl: normalizeAnnouncementUrl(current.linkUrl) }))} /></label>
    </div>
    {(link.linkLabel || link.linkUrl) && !previewLink && <p role="alert" className="text-sm text-destructive">{lang === 'ru' ? 'Укажи текст и полный адрес https://.' : 'Completează textul și adresa completă https://.'}</p>}
    {previewLink && <Button asChild variant="outline"><a href={previewLink.url} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" />{previewLink.label}</a></Button>}
    <label className="block space-y-2 text-sm"><span className="flex items-center gap-2"><ImagePlus className="size-4" />{lang === 'ru' ? 'Фото (необязательно)' : 'Poză (opțional)'}</span><input type="file" accept="image/jpeg,image/png,image/webp" disabled={sending || uploading} onChange={async e => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      setUploading(true);
      try {
        const blob = await prepareImage(file, 1, 1200);
        if (!blob || blob.size > 1024 * 1024) throw new Error('Invalid image');
        const path = await uploadImage('site-media', 'announcements', blob);
        if (!path) throw new Error('Upload failed');
        setImagePath(path);
      } catch { toast.error(lang === 'ru' ? 'Не удалось загрузить фото' : 'Poza nu s-a putut încărca'); }
      finally { setUploading(false); }
    }} /></label>
    {photo && <div className="space-y-2"><img src={photo} alt={lang === 'ru' ? 'Фото уведомления' : 'Poza notificării'} className="max-h-64 w-full rounded-lg object-contain" /><Button type="button" variant="outline" disabled={sending} onClick={() => setImagePath(null)}><X className="size-4" />{lang === 'ru' ? 'Убрать фото' : 'Scoate poza'}</Button></div>}
    <Button type="submit" disabled={sending || uploading || !announcementInput.safeParse({ ...message, ...link }).success}><Send className="size-4" />{sending ? (lang === 'ru' ? 'Отправка…' : 'Se trimite…') : (lang === 'ru' ? 'Отправить всем' : 'Trimite tuturor')}</Button>
    {recipients !== null && <p role="status" className="text-sm text-secondary">{lang === 'ru' ? `Получателей: ${recipients}` : `Notificare trimisă către ${recipients} jucători.`}</p>}
  </form>;
}

function RulesTab() {
  const { t } = useI18n();
  const save = useServerFn(adminSaveSettings);
  const q = useQuery({ queryKey: ["settings"], queryFn: readSettings });
  const [f, setF] = useState<Record<string, string> | null>(null);
  const v = f ?? { rules_ro: q.data?.rules_ro ?? "", rules_ru: q.data?.rules_ru ?? "", announcement_ro: q.data?.announcement_ro ?? "", announcement_ru: q.data?.announcement_ru ?? "" };
  if (q.isLoading) return null;
  if (q.isError) return <ReadFailure onRetry={() => q.refetch()}/>;
  const fields: [string, Key, number][] = [
    ["rules_ro", "rulesRo", 8],
    ["rules_ru", "rulesRu", 8],
    ["announcement_ro", "annRo", 2],
    ["announcement_ru", "annRu", 2],
  ];
  return (
    <form
      className="glass-card space-y-3 p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        await save({ data: v as never });
        toast.success(t("saved"));
        q.refetch();
      }}
    >
      {fields.map(([k, label, rows]) => (
        <label key={k} className="block text-xs">
          {t(label)}
          <textarea className={field} rows={rows} value={v[k]} onChange={(e) => setF({ ...v, [k]: e.target.value })} />
        </label>
      ))}
      <button className={btnSm}>{t("save")}</button>
    </form>
  );
}

function LogsTab() {
  const { lang } = useI18n();
  const api = useQuery({ queryKey: ["admin-api"], queryFn: async () => (await checkedRead(supabase.from("api_sync_logs").select("*").order("created_at", { ascending: false }).limit(50))) ?? [] });
  const audit = useQuery({ queryKey: ["admin-audit"], queryFn: async () => (await checkedRead(supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(50))) ?? [] });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="glass-card divide-y divide-border text-xs">
        <p className="px-3 py-2 font-semibold">API</p>
        {(api.data ?? []).map((l) => (
          <p key={l.id} className="px-3 py-2">
            <span className={l.status === "ok" ? "text-secondary" : "text-destructive"}>{l.status}</span> {l.endpoint} — {l.message} · {fmtDate(l.created_at, lang)}
          </p>
        ))}
      </div>
      <div className="glass-card divide-y divide-border text-xs">
        <p className="px-3 py-2 font-semibold">Audit</p>
        {(audit.data ?? []).map((l) => (
          <p key={l.id} className="px-3 py-2">
            {l.action} {l.target ?? ""} · {fmtDate(l.created_at, lang)}
          </p>
        ))}
      </div>
    </div>
  );
}

function ResetsTab() {
  const { lang } = useI18n();
  const list = useServerFn(adminListResets);
  const decide = useServerFn(adminDecideReset);
  const q = useQuery({ queryKey: ["admin-resets"], queryFn: () => list(), refetchInterval: 5000 });
  const ru = lang === "ru";
  if (q.isPending) return <p role="status" className="p-6 text-center text-muted-foreground">…</p>;
  if (q.isError && !q.data) return <ReadFailure onRetry={() => q.refetch()}/>;
  if (!q.data?.length) return <p className="glass-card p-6 text-center text-sm text-muted-foreground">{ru ? "Нет запросов на смену пароля." : "Nicio cerere de schimbare a parolei."}</p>;
  return (
    <ul className="glass-card divide-y divide-border">
      {q.data.map((r) => (
        <li key={r.id} className="flex items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{r.nickname ?? "—"}</p>
            <p className="text-xs text-muted-foreground">ID {r.ff_uid} · {fmtDate(r.created_at, lang)}</p>
          </div>
          {r.mode === 'telegram' ? (
            <span className="text-xs text-secondary">{ru ? 'Telegram · 60 с' : 'Telegram · 60s'}</span>
          ) : r.status === "approved" ? (
            <span className="text-xs text-secondary">{ru ? "Старый код отключён" : "Codul vechi este dezactivat"}</span>
          ) : (
            <div className="flex gap-2">
              <span className="text-xs text-muted-foreground">{ru ? 'Нужен ранее привязанный Telegram' : 'Necesită Telegram legat anterior'}</span>
              <button className={btnGhost} onClick={async () => { await decide({ data: { id: r.id, approve: false } }); q.refetch(); }}>
                {ru ? "Отклонить" : "Respinge"}
              </button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function AdminCodeGate({ onOk }: { onOk: () => void }) {
  const { lang } = useI18n();
  const ru = lang === "ru";
  const verify = useServerFn(verifyAdminCode);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form className="glass-card mx-auto max-w-[320px] space-y-3 p-5 text-center" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      try {
        const r = await verify({ data: { code } });
        if (r.ok) onOk();
        else if (r.error === "not_admin") toast.error(ru ? "Этот аккаунт не админ. Войдите с ID 2709490297." : "Contul acesta nu e admin. Intră cu ID 2709490297.", { duration: 8000 });
        else toast.error(ru ? "Неверный код" : "Cod greșit");
      } catch { toast.error(ru ? "Ошибка" : "Eroare"); } finally { setBusy(false); }
    }}>
      <h1 className="text-xl">{ru ? "Вход в админ" : "Intrare în admin"}</h1>
      <input className={field + " text-center tracking-[0.4em]"} inputMode="numeric" autoFocus maxLength={12} placeholder="••••••" value={code} onChange={(e) => setCode(e.target.value)} />
      <button className={btnSm + " w-full"} disabled={busy || !code}>{ru ? "Войти" : "Intră"}</button>
    </form>
  );
}
