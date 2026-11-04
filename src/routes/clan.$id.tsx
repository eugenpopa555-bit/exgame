import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { fmtDate } from "@/lib/data";
import { createInvite, findPlayer, inviteByUid, revokeInvite, setMemberRole, setMemberStatus } from "@/lib/exg.functions";
import { prepareImage, uploadImage } from "@/lib/storage";
import { EmptyState, PageHeader } from "@/components/exg/AppFrame";
import { PencilBadge, StoredAvatar } from "@/components/exg/Img";
import { RoleBadge, rankLabel, type ClanRank } from "@/components/exg/RoleBadge";
import { useFfProfile } from "@/components/exg/FfProfile";
import { btnGhost, btnSm, field } from "@/components/exg/ui";

function AddMember({ clanId }: { clanId: string; onChange: () => void }) {
  const { t } = useI18n();
  const find = useServerFn(findPlayer);
  const invite = useServerFn(inviteByUid);
  const mk = useServerFn(createInvite);
  const ru = useI18n().lang === "ru";
  const [uid, setUid] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Awaited<ReturnType<typeof findPlayer>> | null>(null);
  return (
    <section className="glass-card space-y-3 p-5">
      <h2 className="text-base">{t("addMember")}</h2>
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            setRes(await find({ data: { clanId, uid } }));
          } catch {
            toast.error(t("error"));
          } finally {
            setBusy(false);
          }
        }}
      >
        <input className={field} inputMode="numeric" minLength={5} required placeholder={t("ffId")} value={uid} onChange={(e) => (setUid(e.target.value.replace(/\D/g, "")), setRes(null))} />
        <button className={btnSm} disabled={busy}>{t("check")}</button>
      </form>
      {res && !res.found && <p className="text-sm text-gold">{t("playerNotFound")}</p>}
      {res?.found && (
        <div className="podium-entry flex items-center gap-3 rounded-xl border border-border p-3">
          <StoredAvatar bucket="avatars" path={res.player?.avatar_url ?? null} fallback={res.ff?.nickname ?? res.player?.ff_nickname ?? "?"} className="h-11 w-11" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="truncate text-base font-semibold">{res.ff?.nickname ?? res.player?.ff_nickname ?? "—"}</p>
            <p className="text-xs text-muted-foreground">
              ID {uid}
              {res.ff?.level != null && ` · ${t("level")} ${res.ff.level}`}
              {res.ff?.region && ` · ${res.ff.region}`}
            </p>
            {res.ff?.clanName && <p className="truncate text-xs text-muted-foreground">{ru ? "Клан" : "Clan"}: {res.ff.clanName}</p>}
            <p className={`text-[11px] ${res.player ? "text-secondary" : "text-gold"}`}>
              {res.player ? (ru ? "Зарегистрирован в EX GAMING" : "Înregistrat în EX GAMING") : (ru ? "Не зарегистрирован в EX GAMING" : "Neînregistrat în EX GAMING")}
              {!res.ff && ` · ${t("ffUnavailable")}`}
            </p>
          </div>
          {res.inThisClan ? (
            <span className="text-xs text-secondary">{t("alreadyMember")}</span>
          ) : res.inOtherClan ? (
            <span className="text-xs text-gold">{t("inOtherClan")}</span>
          ) : res.player ? (
            <button
              aria-label={t("addMember")}
              className="grid h-10 w-10 place-items-center rounded-full bg-primary text-xl font-bold text-primary-foreground shadow-glow"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const r = await invite({ data: { clanId, userId: res.player!.id } });
                  if (r.ok) { toast.success(t("inviteSent")); setRes(null); setUid(""); }
                  else toast.error(r.error === "already_invited" ? t("alreadyInvited") : r.error === "already_in_clan" ? t("inOtherClan") : t("error"));
                } finally {
                  setBusy(false);
                }
              }}
            >
              +
            </button>
          ) : (
            <button
              className={btnSm}
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const { token } = await mk({ data: { clanId, days: 7 } });
                  const link = `${window.location.origin}/invite/${token}`;
                  const text = `${ru ? "Приглашение в клан на EX GAMING" : "Invitație în clan pe EX GAMING"}: ${link}`;
                  if (navigator.share) await navigator.share({ text }).catch(() => {});
                  else { await navigator.clipboard.writeText(link); toast.success(ru ? "Ссылка скопирована" : "Link copiat"); }
                } catch {
                  toast.error(t("error"));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {ru ? "Ссылка" : "Link invitație"}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

export const Route = createFileRoute("/clan/$id")({
  head: () => ({
    meta: [
      { title: "Pagina clanului — EX GAMING" },
      { name: "description", content: "Pagina clanului Free Fire pe EX GAMING: membri, anunțuri și invitații." },
      { property: "og:title", content: "Pagina clanului — EX GAMING" },
      { property: "og:description", content: "Pagina clanului Free Fire pe EX GAMING: membri, anunțuri și invitații." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ClanPage,
});

function ClanPage() {
  const { id } = Route.useParams();
  const { t, lang } = useI18n();
  const { userId, isAdmin, refresh } = useAuth();
  const logoRef = useRef<HTMLInputElement>(null);
  const mkInvite = useServerFn(createInvite);
  const rmInvite = useServerFn(revokeInvite);
  const setStatus = useServerFn(setMemberStatus);
  const setRole = useServerFn(setMemberRole);
  const profile = useFfProfile();

  const clanQ = useQuery({
    queryKey: ["clan", id, userId],
    queryFn: async () => (await supabase.from("clans").select("*").eq("id", id).maybeSingle()).data,
  });
  const clan = clanQ.data;
  const isLeader = !!clan && clan.leader_id === userId && clan.status === "approved";
  const canManage = isLeader || isAdmin;

  const membersQ = useQuery({
    queryKey: ["members", id, userId],
    enabled: !!userId && !!clan,
    queryFn: async () => {
      const { data: m } = await supabase.from("clan_members").select("user_id, role, status").eq("clan_id", id).neq("status", "removed");
      const ids = (m ?? []).map((x) => x.user_id);
      const { data: p } = ids.length ? await supabase.from("profiles").select("id, ff_nickname, ff_uid, avatar_url, ff_guild_id").in("id", ids) : { data: [] };
      return (m ?? []).map((x) => ({ ...x, p: p?.find((y) => y.id === x.user_id) }));
    },
  });
  const invitesQ = useQuery({
    queryKey: ["invites", id],
    enabled: canManage,
    queryFn: async () => (await supabase.from("clan_invites").select("*").eq("clan_id", id).eq("revoked", false).order("created_at", { ascending: false })).data ?? [],
  });
  const [ann, setAnn] = useState<string | null>(null);

  if (clanQ.isLoading) return <PageHeader />;
  if (!clan)
    return (
      <>
        <PageHeader />
        <main className="px-4">
          <EmptyState title={t("noClans")} />
        </main>
      </>
    );

  const visible = (membersQ.data ?? []).filter((m) => m.status === "active");
  const pending = (membersQ.data ?? []).filter((m) => m.status === "pending");
  const inviteUrl = (token: string) => `${window.location.origin}/invite/${token}`;

  const updateClan = async (patch: { logo_url?: string; slogan?: string | null; announcement?: string; require_leader_approval?: boolean }) => {
    const { error } = await supabase.from("clans").update(patch).eq("id", id);
    if (error) { toast.error(t("error")); return; }
    toast.success(t("saved"));
    clanQ.refetch();
    refresh();
  };

  return (
    <>
      <PageHeader />
      <main className="space-y-5 px-4">
        <section className="glass-card flex flex-col items-center p-6 text-center">
          <button className="group relative" disabled={!isLeader} onClick={() => logoRef.current?.click()} aria-label={t("logo")}>
            <StoredAvatar bucket="clan-logos" path={clan.logo_url} fallback={clan.name ?? "CL"} className="h-24 w-24 border-2 border-primary text-2xl shadow-glow" />
            {isLeader && <PencilBadge />}
          </button>
          <input
            ref={logoRef}
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const blob = await prepareImage(f, 3, 512);
              if (!blob) { toast.error(t("photoTooBig")); return; }
              const path = await uploadImage("clan-logos", id, blob);
              if (!path) { toast.error(t("error")); return; }
              updateClan({ logo_url: path });
            }}
          />
          <h1 className="mt-3 break-all text-xl">{clan.name ?? t("unnamed")}</h1>
          <SloganEditor slogan={clan.slogan} canEdit={isLeader} onSave={(v) => updateClan({ slogan: v || null })} />
          <p className="text-sm text-muted-foreground">
            Guild ID {clan.guild_id} · {clan.region}
            {clan.level != null && ` · ${t("level")} ${clan.level}`}
            {clan.member_num != null && ` · ${clan.member_num}/${clan.capacity ?? "—"}`}
          </p>
          <p className="mt-2 text-sm">
            {clan.points_status === "verified" && clan.points != null ? (
              <span className="text-gold">
                {clan.points.toLocaleString()} {t("points")} · {t("updated")} {fmtDate(clan.points_updated_at, lang)}
              </span>
            ) : (
              <span className="text-muted-foreground">{t("pointsUnavailable")}</span>
            )}
          </p>
          {clan.status !== "approved" && <p className="mt-2 text-xs text-gold">{t(`status_${clan.status}` as "status_pending")}</p>}
        </section>

        {(clan.announcement || isLeader) && (
          <section className="glass-card space-y-2 p-5">
            <h2 className="text-base">📌 {t("announcement")}</h2>
            {isLeader ? (
              <>
                <textarea className={field} rows={3} value={ann ?? clan.announcement ?? ""} onChange={(e) => setAnn(e.target.value)} maxLength={500} />
                <button className={btnSm} onClick={() => updateClan({ announcement: ann ?? "" })}>
                  {t("save")}
                </button>
              </>
            ) : (
              <p className="whitespace-pre-wrap text-sm">{clan.announcement}</p>
            )}
          </section>
        )}

        {canManage && (
          <section className="glass-card space-y-3 p-5">
            <h2 className="text-base">{t("invite")}</h2>
            <p className="text-xs text-muted-foreground">{t("inviteNote")}</p>
            {isLeader && (
              <label className="flex items-center justify-between gap-3 text-sm">
                {t("requireApproval")}
                <input type="checkbox" checked={clan.require_leader_approval} onChange={(e) => updateClan({ require_leader_approval: e.target.checked })} />
              </label>
            )}
            <button
              className={btnSm}
              onClick={async () => {
                const { token } = await mkInvite({ data: { clanId: id, days: 7 } });
                await navigator.clipboard?.writeText(inviteUrl(token)).catch(() => {});
                toast.success(t("copied"));
                invitesQ.refetch();
              }}
            >
              {t("createInvite")}
            </button>
            {(invitesQ.data ?? [])
              .filter((i) => new Date(i.expires_at) > new Date())
              .map((i) => (
                <div key={i.id} className="flex items-center gap-2 text-xs">
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">
                    {t("expires")} {fmtDate(i.expires_at, lang)}
                  </span>
                  <button className={btnGhost} onClick={() => navigator.clipboard.writeText(inviteUrl(i.token)).then(() => toast.success(t("copied")))}>
                    {t("copy")}
                  </button>
                  <button className={btnGhost} onClick={() => rmInvite({ data: { id: i.id, clanId: id } }).then(() => invitesQ.refetch())}>
                    {t("revoke")}
                  </button>
                </div>
              ))}
          </section>
        )}

        {canManage && <AddMember clanId={id} onChange={() => membersQ.refetch()} />}

        {canManage && pending.length > 0 && (
          <section className="glass-card space-y-2 p-5">
            <h2 className="text-base">{t("pendingMembers")}</h2>
            {pending.map((m) => (
              <div key={m.user_id} className="flex items-center gap-2">
                <StoredAvatar bucket="avatars" path={m.p?.avatar_url} fallback={m.p?.ff_nickname ?? "?"} className="h-9 w-9" />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="truncate">{m.p?.ff_nickname ?? "—"}</p>
                  <p className="text-xs text-muted-foreground">
                    UID {m.p?.ff_uid} {m.p?.ff_guild_id === clan.guild_id ? "✓" : ""}
                  </p>
                </div>
                <button className={btnSm} onClick={() => setStatus({ data: { clanId: id, userId: m.user_id, status: "active" } }).then((r) => { if (r.ok) membersQ.refetch(); else toast.error(t("alreadyInClan")); })}>
                  {t("approve")}
                </button>
                <button className={btnGhost} onClick={() => setStatus({ data: { clanId: id, userId: m.user_id, status: "removed" } }).then(() => membersQ.refetch())}>
                  {t("reject")}
                </button>
              </div>
            ))}
          </section>
        )}

        {userId && visible.length > 0 && (
          <section className="glass-card space-y-2 p-5">
            <h2 className="text-base">
              {t("members")} ({visible.length})
            </h2>
            {visible.map((m) => {
              const rank: ClanRank = m.user_id === clan.leader_id ? "leader" : m.role === "coleader" ? "coleader" : m.role === "officer" ? "officer" : "member";
              return (
                <div key={m.user_id} className="flex items-center gap-2">
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    onClick={() => profile.open({ userId: m.user_id, nickname: m.p?.ff_nickname ?? null, avatar: m.p?.avatar_url ?? null, clanName: clan?.name ?? null, registered: true })}
                  >
                    <StoredAvatar bucket="avatars" path={m.p?.avatar_url} fallback={m.p?.ff_nickname ?? "?"} className="h-9 w-9" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{m.p?.ff_nickname ?? "—"}</p>
                      <RoleBadge rank={rank} />
                    </div>
                  </button>
                  {canManage && rank !== "leader" && (
                    <>
                      <select
                        aria-label="Rang"
                        className="rounded-lg border border-border bg-input px-2 py-1 text-xs"
                        value={rank}
                        onChange={(e) =>
                          setRole({ data: { clanId: id, userId: m.user_id, role: e.target.value } })
                            .then(() => { toast.success(t("saved")); membersQ.refetch(); })
                            .catch(() => toast.error(t("error")))
                        }
                      >
                        {(["member", "officer", "coleader"] as const).map((r) => (
                          <option key={r} value={r}>{rankLabel(r, lang)}</option>
                        ))}
                      </select>
                      <button className={btnGhost} onClick={() => setStatus({ data: { clanId: id, userId: m.user_id, status: "removed" } }).then(() => membersQ.refetch())}>
                        {t("remove")}
                      </button>
                    </>
                  )}
                </div>
              );
            })}
            <Link to="/mesaje" className="block pt-2 text-sm text-secondary">
              {t("openChat")} ›
            </Link>
          </section>
        )}
      </main>
      {profile.node}
    </>
  );
}

function SloganEditor({ slogan, canEdit, onSave }: { slogan: string | null; canEdit: boolean; onSave: (v: string) => void }) {
  const { lang } = useI18n();
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(slogan ?? "");
  const L = lang === "ru"
    ? { add: "Добавить слоган клана", save: "Сохранить", cancel: "Отмена", hint: "символов" }
    : { add: "Adaugă sloganul clanului", save: "Salvează", cancel: "Anulează", hint: "caractere" };
  if (editing)
    return (
      <form className="mt-2 w-full max-w-xs space-y-2" onSubmit={(e) => { e.preventDefault(); onSave(val.trim()); setEditing(false); }}>
        <input autoFocus className="w-full rounded-xl border border-border bg-input px-3 py-2 text-center text-sm italic" value={val} maxLength={50} onChange={(e) => setVal(e.target.value.slice(0, 50))} />
        <div className="flex items-center justify-between text-xs">
          <span className={val.length >= 50 ? "text-destructive" : "text-muted-foreground"}>{val.length}/50 {L.hint}</span>
          <span className="flex gap-3">
            <button type="button" className="text-muted-foreground" onClick={() => { setVal(slogan ?? ""); setEditing(false); }}>{L.cancel}</button>
            <button className="font-semibold text-primary">{L.save}</button>
          </span>
        </div>
      </form>
    );
  if (slogan)
    return (
      <p className="mt-1.5 max-w-xs break-words text-sm italic text-muted-foreground">
        “{slogan}”
        {canEdit && <button className="ml-1.5 text-primary" aria-label={L.add} onClick={() => setEditing(true)}>✎</button>}
      </p>
    );
  return canEdit ? <button className="mt-1.5 text-xs font-semibold text-primary" onClick={() => setEditing(true)}>✎ {L.add}</button> : null;
}
