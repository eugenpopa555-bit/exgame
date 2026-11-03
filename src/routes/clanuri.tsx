import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { useRankedClans } from "@/lib/data";
import { applyClan, previewGuild } from "@/lib/exg.functions";
import { EmptyState, PageHeader } from "@/components/exg/AppFrame";
import { StoredAvatar } from "@/components/exg/Img";
import { btn, field } from "@/components/exg/ui";

const REGIONS = ["EU", "IND", "BR", "SG", "RU", "ID", "TW", "US", "VN", "TH", "ME", "PK", "CIS", "BD", "NA", "SAC"];

export const Route = createFileRoute("/clanuri")({
  head: () => ({
    meta: [
      { title: "Clanuri aprobate — EX GAMING" },
      { name: "description", content: "Lista clanurilor Free Fire aprobate și înregistrarea clanului tău." },
      { property: "og:title", content: "Clanuri aprobate — EX GAMING" },
      { property: "og:description", content: "Lista clanurilor Free Fire aprobate și înregistrarea clanului tău." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Clans,
});

function Apply() {
  const { t } = useI18n();
  const { userId, profile, ledClan, refresh } = useAuth();
  const preview = useServerFn(previewGuild);
  const apply = useServerFn(applyClan);
  const [region, setRegion] = useState(profile?.ff_region ?? "EU");
  const [guildId, setGuildId] = useState("");
  const [note, setNote] = useState("");
  const [found, setFound] = useState<Awaited<ReturnType<typeof previewGuild>> | null>(null);
  const [busy, setBusy] = useState(false);

  if (!userId)
    return (
      <Link to="/auth" search={{ next: "/clanuri" }} className={`${btn} block text-center`}>
        {t("signInFirst")}
      </Link>
    );
  if (!profile?.ff_uid)
    return (
      <Link to="/profil" className="block text-sm text-secondary">
        {t("linkFirst")}
      </Link>
    );
  if (ledClan && ledClan.status !== "rejected")
    return (
      <p className="text-sm">
        {t("myApplication")}: <b>{ledClan.name ?? ledClan.guild_id}</b> — {t(`status_${ledClan.status}` as "status_pending")}
      </p>
    );

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <select className={field} value={region} onChange={(e) => setRegion(e.target.value)} aria-label={t("region")}>
          {REGIONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <input className={`${field} col-span-2`} inputMode="numeric" placeholder={t("guildId")} value={guildId} onChange={(e) => (setGuildId(e.target.value), setFound(null))} />
      </div>
      {!found ? (
        <button
          className={btn}
          disabled={busy || guildId.length < 4}
          onClick={async () => {
            setBusy(true);
            try {
              setFound(await preview({ data: { region, guildId } }));
            } catch {
              toast.error(t("error"));
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? t("loading") : t("check")}
        </button>
      ) : (
        <>
          {found.data ? (
            <div className="rounded-xl border border-border p-3 text-sm">
              <p className="font-semibold">{found.data.name}</p>
              <p className="text-muted-foreground">
                ID {guildId} · {t("level")} {found.data.level ?? "—"} · {t("members")} {found.data.memberNum ?? "—"}/{found.data.capacity ?? "—"}
              </p>
              {found.data.captainId && <p className="text-muted-foreground">{t("leader")} UID: {found.data.captainId}</p>}
            </div>
          ) : (
            <p className="text-sm text-gold">{t("guildNotFound")}</p>
          )}
          <textarea className={field} rows={2} placeholder={t("note")} value={note} onChange={(e) => setNote(e.target.value)} />
          <button
            className={btn}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const r = await apply({ data: { region, guildId, note } });
                if (!r.ok) toast.error(r.error === "clan_exists" ? t("clanExists") : r.error === "link_uid_first" ? t("linkFirst") : t("error"));
                else {
                  toast.success(t("applicationSent"));
                  await refresh();
                }
              } catch {
                toast.error(t("error"));
              } finally {
                setBusy(false);
              }
            }}
          >
            {t("sendApplication")}
          </button>
        </>
      )}
    </div>
  );
}

function Clans() {
  const { t } = useI18n();
  const { data: clans, isLoading } = useRankedClans();
  return (
    <>
      <PageHeader />
      <main className="space-y-6 px-4">
        <h1 className="text-2xl">{t("approvedClans")}</h1>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">{t("loading")}</p>
        ) : !clans?.length ? (
          <EmptyState title={t("noClans")} />
        ) : (
          <ul className="glass-card divide-y divide-border">
            {clans.map((c) => (
              <li key={c.id}>
                <Link to="/clan/$id" params={{ id: c.id }} className="flex items-center gap-3 px-4 py-3">
                  <StoredAvatar bucket="clan-logos" path={c.logo_url} fallback={c.name ?? "CL"} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{c.name ?? t("unnamed")}</p>
                    <p className="text-xs text-muted-foreground">
                      ID {c.guild_id} · {c.region}
                    </p>
                  </div>
                  <span className="text-muted-foreground">›</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <section className="glass-card space-y-3 p-5">
          <h2 className="text-lg">{t("applyLeader")}</h2>
          <p className="text-sm text-muted-foreground">{t("applyHint")}</p>
          <Apply />
        </section>
      </main>
    </>
  );
}
