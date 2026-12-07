import racingCover from '@/assets/diamond-racing-cover.jpg';
import wheelCover from '@/assets/lucky-wheel-game-cover.png.asset.json';
import pianoCover from '@/assets/piano-tiles-cover.png.asset.json';
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { fmtDate } from "@/lib/data";
import { useNotifications } from "@/lib/notifications";
import { approveWarRequest, respondInvite, respondKwRoomInvite } from "@/lib/exg.functions";
import { respondFriendRequest } from "@/lib/players.functions";
import { EmptyState, PageHeader } from "@/components/exg/AppFrame";
import { useFfProfile } from "@/components/exg/FfProfile";
import { btnGhost, btnSm } from "@/components/exg/ui";
import { Button } from "@/components/ui/button";
import { announcementBody, announcementLink } from "@/lib/announcements";
import { ExternalLink } from 'lucide-react';
import { useSignedUrl } from '@/lib/storage';
import { isGameVisible, useGameSchedules } from '@/lib/game-schedule';
import { ReadFailure } from '@/components/exg/ReadFailure';

function AnnouncementPhoto({ path }: { path: string }) {
  const url = useSignedUrl('site-media', path);
  return url ? <img src={url} alt="EX GAMING" className="h-auto max-h-96 w-full rounded-lg object-contain" /> : null;
}

export const Route = createFileRoute("/notificari")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Notificări — EX GAMING" },
      { name: "description", content: "Invitații în clan și răspunsuri la cereri pe EX GAMING." },
      { property: "og:title", content: "Notificări — EX GAMING" },
      { property: "og:description", content: "Invitații în clan și răspunsuri la cereri pe EX GAMING." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NotificationsPage,
});

function NotificationsPage() {
  const { t, lang } = useI18n();
  const { ready, userId, refresh } = useAuth();
  const { data, refetch, unread, markRead, isError, isPending } = useNotifications();
  const navigate = useNavigate();
  const respond = useServerFn(respondInvite);
  const respondFriend = useServerFn(respondFriendRequest);
  const approveKw = useServerFn(approveWarRequest);
  const respondRoom = useServerFn(respondKwRoomInvite);
  const profile = useFfProfile();
  const schedules = useGameSchedules();
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!userId || !unread) return;
    const ids = (data ?? []).filter((n) => !n.read && n.type !== "kw_room_invite" && n.type !== "race_invite" && n.type !== "clan_invite" && n.type !== "kw_challenge" && n.type !== "kw_member_request" && n.type !== "friend_request").map((n) => n.id);
    if (ids.length) supabase.from("notifications").update({ read: true }).in("id", ids).then(() => refetch());
  }, [userId, unread, data, refetch]);

  if (!ready) return <PageHeader />;
  if (!userId)
    return (
      <>
        <PageHeader />
        <main className="px-4">
          <Link to="/auth" search={{ next: "/notificari" }} className="glass-card block p-5 text-center text-primary">
            {t("signInFirst")}
          </Link>
        </main>
      </>
    );

  return (
    <>
      <PageHeader />
      <main className="space-y-4 px-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl">{t("notificationsTitle")}</h1>
          {unread > 0 && <Button size="sm" variant="outline" disabled={busy === 'all'} onClick={async () => {
            setBusy('all');
            try {
              const ok = await markRead();
              if (ok) toast.success(lang === 'ru' ? 'Все уведомления прочитаны' : 'Toate notificările au fost citite');
              else toast.error(t('error'));
            } finally { setBusy(null); }
          }}>{lang === 'ru' ? 'Прочитать все' : 'Citește tot'}</Button>}
        </div>
        {isError && <ReadFailure onRetry={() => refetch()}/>}
        {isPending ? <p role="status">{t('loading')}</p> : !data?.length ? (
          isError ? null : <EmptyState title={t("noNotifications")} />
        ) : (
          <ul className="space-y-2">
            {data.map((n) => {
              if (n.type === 'chat_report_response') return <li key={n.id} className="glass-card space-y-2 p-4 text-sm"><p className="whitespace-pre-wrap">{announcementBody(n,lang)}</p><p className="text-xs text-muted-foreground">{fmtDate(n.created_at,lang)}</p></li>;
              if (n.type.startsWith('social_') && n.social_item_id) return <li key={n.id} className="glass-card space-y-2 p-4 text-sm"><p>{announcementBody(n,lang)}</p><Link to={n.social_kind==='story'?'/stiri/story/$id':'/stiri/postare/$id'} params={{id:n.social_item_id}} className="text-primary">{lang==='ru'?'Открыть':'Deschide'} ›</Link><p className="text-xs text-muted-foreground">{fmtDate(n.created_at,lang)}</p></li>;
              const link = n.type === 'global_announcement' ? announcementLink(n.link_label, n.link_url) : null;
              if (n.type === 'game_playing') return (
                <li key={n.id} className="glass-card flex items-center gap-3 p-3 text-sm">
                  <img src={n.image_path?.includes('piano') ? pianoCover.url : n.image_path?.includes('racing') ? racingCover : wheelCover.url} alt="" className="h-14 w-14 shrink-0 rounded object-cover" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="break-words">{announcementBody(n, lang)}</p>
                    {isGameVisible(schedules.data, n.image_path?.includes('piano') ? 'piano-tiles' : n.image_path?.includes('racing') ? 'diamond-racing' : 'lucky-wheel') ? <Link to={n.image_path?.includes('piano') ? '/gaming/piano-tiles' : n.image_path?.includes('racing') ? '/gaming/diamond-racing' : '/gaming/roata-norocului'} className="text-primary">{lang === 'ru' ? 'Играть тоже' : 'Joacă și tu'} ›</Link> : <p className="text-muted-foreground">{lang === 'ru' ? 'Игра недоступна' : 'Joc indisponibil'}</p>}
                    <p className="text-xs text-muted-foreground">{fmtDate(n.created_at, lang)}</p>
                  </div>
                </li>
              );
              if (n.type === 'global_announcement') return (
                <li key={n.id} className="glass-card space-y-2 p-4 text-sm">
                  <p className="font-semibold text-primary">EX GAMING · {lang === 'ru' ? 'Объявление' : 'Anunț'}</p>
                  <p className="whitespace-pre-wrap break-words">{announcementBody(n, lang)}</p>
                  {n.image_path && <AnnouncementPhoto path={n.image_path} />}
                  {link && <Button asChild variant="outline" className="max-w-full"><a href={link.url} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4 shrink-0" /><span className="truncate">{link.label}</span></a></Button>}
                  <p className="text-xs text-muted-foreground">{fmtDate(n.created_at, lang)}</p>
                </li>
              );
              if (n.type === 'race_invite' && n.race_room_id) {
                const roomId = n.race_room_id;
                return <li key={n.id} className="glass-card flex items-start gap-3 p-3 text-sm">
                  <img src={racingCover} alt="" className="h-14 w-14 shrink-0 rounded object-cover" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="break-words">{announcementBody(n, lang)}</p>
                    {!n.read && <div className="flex gap-2">{[true, false].map(accept => <Button key={String(accept)} size="sm" variant={accept ? 'default' : 'outline'} disabled={busy === n.id || (accept && !isGameVisible(schedules.data, 'diamond-racing'))} onClick={async () => {
                      setBusy(n.id);
                      try {
                        const { data: r } = await supabase.rpc('respond_race_invite', { _room: roomId, _accept: accept });
                        await markRead([n.id]);
                        if (r !== 'ok') toast.error(lang === 'ru' ? 'Гонка уже недоступна' : 'Cursa nu mai este disponibilă');
                        else if (accept) navigate({ to: '/gaming/race-room/$id', params: { id: roomId } });
                      } finally { setBusy(null); }
                    }}>{accept ? t('accept') : t('reject')}</Button>)}</div>}
                    <p className="text-xs text-muted-foreground">{fmtDate(n.created_at, lang)}</p>
                  </div>
                </li>;
              }
              if (n.type === 'kw_room_invite' && n.war_id) {
                const warId = n.war_id;
                return <li key={n.id} className="glass-card space-y-2 p-4 text-sm">
                  <p>{n.actor_name ?? 'EX GAMING'} · {lang === 'ru' ? 'Приглашение в комнату KW' : 'Invitație în camera KW'}</p>
                  {!n.read && <div className="flex gap-2">{[true, false].map(accept => <Button key={String(accept)} variant={accept ? 'default' : 'outline'} disabled={busy === n.id} onClick={async () => {
                    setBusy(n.id);
                    try {
                      const result = await respondRoom({ data: { warId, accept } });
                      if (!result.ok) { toast.error(t('error')); return; }
                      await markRead([n.id]);
                    } finally { setBusy(null); }
                  }}>{accept ? t('accept') : t('reject')}</Button>)}</div>}
                  <Link to="/kwroom/$id" params={{ id: warId }} className="text-primary">{t('kwOpenChat')} ›</Link>
                </li>;
              }
              if (n.type === "player_followed") return (
                <li key={n.id} className={`glass-card space-y-2 p-4 text-sm ${!n.read ? "border-primary/60" : ""}`}>
                  <p><Button variant="link" className="h-auto p-0 font-semibold text-secondary" disabled={!n.actor_id} onClick={() => profile.open({ userId: n.actor_id, nickname: n.actor_name })}>{n.actor_name ?? "—"}</Button>{" "}{lang === "ru" ? "подписался(-ась) на тебя" : "a început să te urmărească"}</p>
                  <p className="text-xs text-muted-foreground">{fmtDate(n.created_at, lang)}</p>
                </li>
              );
              if (n.type.startsWith("friend_")) {
                const ru = lang === "ru";
                const msg = { friend_request: ru ? "хочет добавить тебя в друзья" : "vrea să fie prietenul tău", friend_accepted: ru ? "принял(а) твою заявку в друзья" : "a acceptat cererea de prietenie", friend_rejected: ru ? "отклонил(а) твою заявку в друзья" : "a respins cererea de prietenie" }[n.type] ?? "";
                const pending = n.type === "friend_request" && !n.read && n.friendship_id;
                return (
                  <li key={n.id} className={`glass-card space-y-2 p-4 text-sm ${!n.read ? "border-primary/60" : ""}`}>
                    <p>
                      {n.friendship_id ? (
                        <button type="button" className="font-semibold text-secondary underline-offset-2 hover:underline" onClick={() => profile.open({ friendshipId: n.friendship_id, nickname: n.actor_name })}>
                          {n.actor_name ?? "—"}
                        </button>
                      ) : (
                        <b>{n.actor_name ?? "—"}</b>
                      )}{" "}
                      {msg}
                    </p>
                    <p className="text-xs text-muted-foreground">{fmtDate(n.created_at, lang)}</p>
                    {pending && (
                      <div className="flex gap-2">
                        {[true, false].map((accept) => (
                          <button key={String(accept)} className={accept ? btnSm : btnGhost} disabled={busy === n.id} onClick={async () => {
                            setBusy(n.id);
                            try {
                              const r = await respondFriend({ data: { friendshipId: n.friendship_id!, accept } });
                              r.ok ? toast.success(t("saved")) : toast.error(t("error"));
                              await refetch();
                            } finally {
                              setBusy(null);
                            }
                          }}>{accept ? t("accept") : t("reject")}</button>
                        ))}
                      </div>
                    )}
                  </li>
                );
              }
              const text = t(
                ({ join_request: "nJoinRequest", clan_invite: "nInvite", invite_accepted: "nAccepted", kw_challenge: "nKwChallenge", kw_accepted: "nKwAccepted", kw_rejected: "nKwRejected", kw_closed: "nKwClosed", kw_member_request: "nKwMemberRequest", kw_req_approved: "nKwReqApproved", kw_req_denied: "nKwReqDenied", kw_room_invite: "nKwChallenge" } as const)[n.type as "clan_invite"] ?? "nRejected",
              );
              const pendingInvite = n.type === "clan_invite" && !n.read && n.request_id;
              const pendingKw = n.type === "kw_member_request" && !n.read && n.war_id;
              return (
                <li key={n.id} className={`glass-card space-y-2 p-4 text-sm ${!n.read ? "border-primary/60" : ""}`}>
                  <p>
                    <b>{n.actor_name ?? "—"}</b> {text} <b className="text-primary">{n.clan_name ?? "—"}</b>
                  </p>
                  <p className="text-xs text-muted-foreground">{fmtDate(n.created_at, lang)}</p>
                  {n.type === "join_request" && n.clan_id && (
                    <Link to="/clan/$id" params={{ id: n.clan_id }} className={btnSm + " inline-block"}>
                      {t("pendingMembers")} ›
                    </Link>
                  )}
                  {n.war_id && (
                    <Link to="/kw/$id" params={{ id: n.war_id }} className={btnSm + " inline-block"}>
                      {t("kwOpenChat")} ›
                    </Link>
                  )}
                  {pendingKw && (
                    <div className="flex gap-2">
                      {[true, false].map((accept) => (
                        <button key={String(accept)} className={accept ? btnSm : btnGhost} disabled={busy === n.id} onClick={async () => {
                          setBusy(n.id);
                          try {
                            const r = await approveKw({ data: { warId: n.war_id!, accept } });
                            r.ok ? toast.success(t("saved")) : toast.error(r.error === "not_leader" ? t("kwLeaderOnly") : t("kwTaken"));
                            await refetch();
                          } finally {
                            setBusy(null);
                          }
                        }}>{accept ? t("accept") : t("reject")}</button>
                      ))}
                    </div>
                  )}
                  {pendingInvite && (
                    <div className="flex gap-2">
                      {[true, false].map((accept) => (
                        <button
                          key={String(accept)}
                          className={accept ? btnSm : btnGhost}
                          disabled={busy === n.id}
                          onClick={async () => {
                            setBusy(n.id);
                            try {
                              const r = await respond({ data: { requestId: n.request_id!, accept } });
                              if (!r.ok) toast.error(r.error === "not_in_clan" ? t("notInFfClan") : r.error === "unavailable" ? t("clanCheckDown") : r.error === "already_in_clan" ? t("alreadyInClan") : t("error"));
                              else {
                                toast.success(t("saved"));
                                await refresh();
                              }
                              await refetch();
                            } finally {
                              setBusy(null);
                            }
                          }}
                        >
                          {accept ? t("accept") : t("reject")}
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </main>
      {profile.node}
    </>
  );
}
