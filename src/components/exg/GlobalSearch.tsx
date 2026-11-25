import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { getPlayer, searchPlayers, sendFriendRequest, respondFriendRequest, playerSearchMeta, mutualFriends, type PublicPlayer, type SearchMeta } from "@/lib/players.functions";
import { ChevronRight, Star, UserPlus, UserCheck, History, Trash2, X } from "lucide-react";
import { readRecentPlayerIds, rememberPlayerId, saveRecentPlayerIds } from "@/lib/recent-player-search";
import { setPlayerFollow } from "@/lib/following.functions";
import { useQueryClient } from "@tanstack/react-query";
import { StoredAvatar } from "./Img";
import { PrimeBadge } from "./PrimeBadge";
import { PlayerClanName } from "./PlayerClanName";
import { FfProfileDialog } from "./FfProfile";
import { btn, btnGhost, btnSm, field } from "./ui";
import { Button } from "@/components/ui/button";
import searchIce from "@/assets/winter-search-icon.png";
import { Search } from 'lucide-react';
import { useWinter } from '@/lib/season-provider';
import { ReadFailure } from './ReadFailure';

type Detail = Awaited<ReturnType<typeof getPlayer>>;

export function GlobalSearch() {
  const winter = useWinter();
  const { lang } = useI18n();
  const ru = lang === "ru";
  const L = (r: string, u: string) => (ru ? u : r);
  const { userId } = useAuth();
  const search = useServerFn(searchPlayers);
  const fetchPlayer = useServerFn(getPlayer);
  const addFriend = useServerFn(sendFriendRequest);
  const respond = useServerFn(respondFriendRequest);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ results: PublicPlayer[]; ffDown: boolean } | null>(null);
  const [sel, setSel] = useState<PublicPlayer | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [showProfile, setShowProfile] = useState(false);
  const [meta, setMeta] = useState<Record<string, SearchMeta>>({});
  const [mutualOf, setMutualOf] = useState<PublicPlayer | null>(null);
  const [mutualList, setMutualList] = useState<PublicPlayer[] | null>(null);
  const [mutualError, setMutualError] = useState(false);
  const mutualRequest = useRef(0), detailRequest = useRef(0);
  const fetchMeta = useServerFn(playerSearchMeta);
  const fetchMutual = useServerFn(mutualFriends);
  const loadMeta = async (results: PublicPlayer[]) => {
    const ids = results.map((r) => r.id).filter(Boolean) as string[];
    if (!ids.length) return setMeta({});
    try { setMeta((await fetchMeta({ data: { ids } })).meta); } catch { /* row extras are optional */ }
  };
  const showMutual = async (p: PublicPlayer) => {
    if (!p.id) return;
    const request = ++mutualRequest.current;
    if (mutualOf?.id !== p.id) setMutualList(null);
    setMutualOf(p); setMutualError(false);
    try { const response = await fetchMutual({ data: { id: p.id } }); if (request === mutualRequest.current) setMutualList(response.players); }
    catch { if (request === mutualRequest.current) setMutualError(true); }
  };
  const follow = useServerFn(setPlayerFollow);
  const qc = useQueryClient();
  const quickFollow = async (p: PublicPlayer) => {
    const m = meta[p.id!];
    if (!m) return;
    const next = !m.following;
    setMeta((cur) => ({ ...cur, [p.id!]: { ...m, following: next } }));
    try {
      await follow({ data: { userId: p.id!, follow: next } });
      toast.success(next ? L("Îl urmărești acum", "Ты подписался") : L("Nu mai urmărești", "Подписка отменена"));
      qc.invalidateQueries({ queryKey: ["player-follow"] });
    } catch {
      setMeta((cur) => ({ ...cur, [p.id!]: m }));
      toast.error(L("Nu s-a putut", "Не удалось"));
    }
  };
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setRecentIds(userId ? readRecentPlayerIds(userId) : []);
  }, [userId, open]);

  const updateRecentIds = (ids: string[]) => {
    setRecentIds(ids);
    if (userId) saveRecentPlayerIds(userId, ids);
  };

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const run = async (query = q) => {
    const term = query.trim();
    if (term.length < 2 || busy) return;
    setQ(term);
    updateRecentIds(rememberPlayerId(recentIds, term));
    setBusy(true);
    setSel(null);
    try {
      const r = await search({ data: { q: term } });
      setRes(r);
      loadMeta(r.results);
    } catch {
      toast.error(L("Eroare la căutare", "Ошибка поиска"));
    } finally {
      setBusy(false);
    }
  };

  const openPlayer = async (p: PublicPlayer) => {
    const request = ++detailRequest.current;
    setSel(p);
    if (sel?.id !== p.id) setDetail(null);
    setShowProfile(true);
    if (p.id) try { const response = await fetchPlayer({ data: { id: p.id } }); if (request === detailRequest.current) setDetail(response); }
    catch { toast.error(L('Datele jucătorului sunt temporar indisponibile.', 'Данные игрока временно недоступны.')); }
  };

  const share = async (text: string) => {
    if (navigator.share) await navigator.share({ text }).catch(() => {});
    else {
      await navigator.clipboard.writeText(text);
      toast.success(L("Link copiat", "Ссылка скопирована"));
    }
  };

  const f = detail?.friendship;
  const friendLabel = !f ? null : f.status === "accepted" ? L("Prieteni ✅", "Друзья ✅") : f.status === "rejected" ? L("Cerere respinsă", "Заявка отклонена") : f.incoming ? null : L("Cerere trimisă", "Заявка отправлена");

  return (
    <>
      {sel && showProfile && (
        <FfProfileDialog
          target={{ uid: sel.uid, nickname: sel.nickname, level: sel.level, region: sel.region, avatar: sel.avatar, clanName: sel.clanName, registered: sel.registered }}
          onClose={() => setShowProfile(false)}
        />
      )}
      <button
        onClick={() => setOpen(true)}
        className="winter-search mx-2 flex min-w-0 flex-1 items-center gap-1.5 rounded-full border border-border bg-card/70 px-3 py-2 text-xs text-muted-foreground transition-colors hover:text-primary"
      >
        {winter ? <img src={searchIce} alt="" width={20} height={20} className="h-5 w-5 shrink-0 object-contain" /> : <Search className="h-5 w-5 shrink-0" />}
        <span className="truncate">{L("Caută jucători", "Найти игроков")}</span>
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-background/80 px-3 pt-[calc(1rem+env(safe-area-inset-top))] backdrop-blur-sm" onClick={() => setOpen(false)}>
          <div role="dialog" aria-label={L("Caută jucători", "Найти игроков")} className="winter-search-dialog glass-card max-h-[85dvh] w-full max-w-md overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg">{sel ? L("Profil jucător", "Профиль игрока") : L("Caută jucători", "Найти игроков")}</h2>
              <button aria-label="×" onClick={() => (sel ? setSel(null) : setOpen(false))} className="text-2xl leading-none text-muted-foreground">{sel ? "‹" : "×"}</button>
            </div>
            {mutualOf && (
              <div className="mb-3 rounded-xl border border-primary/50 bg-card/80 p-3">
                <div className="mb-2 flex items-center justify-between text-sm">
                  <b>{L("Prieteni comuni cu", "Общие друзья с")} {mutualOf.nickname}</b>
                  <button aria-label="×" className="text-xl leading-none text-muted-foreground" onClick={() => setMutualOf(null)}>×</button>
                </div>
                {mutualError && <ReadFailure onRetry={() => showMutual(mutualOf)}/>}
                {!mutualList ? mutualError ? null : <p className="text-xs text-muted-foreground">…</p> : !mutualList.length ? mutualError ? null : <p className="text-xs text-muted-foreground">{L("Nu aveți prieteni comuni în EX GAMING.", "Нет общих друзей в EX GAMING.")}</p> : (
                  <ul className="space-y-1.5">
                    {mutualList.map((x) => (
                      <li key={x.id}><button className="flex w-full items-center gap-2 text-left text-sm" onClick={() => { setMutualOf(null); openPlayer(x); }}>
                        <StoredAvatar bucket="avatars" path={x.avatar} fallback={(x.nickname ?? "EX").slice(0, 2).toUpperCase()} className="h-8 w-8" />
                        <span className="truncate">{x.nickname ?? "—"}</span><span className="text-xs text-muted-foreground">⭐ {x.level ?? "—"}</span>
                      </button></li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {!userId ? (
              <Link to="/auth" search={{ next: "/" }} className={`${btn} block text-center`} onClick={() => setOpen(false)}>{L("Intră în cont pentru a căuta", "Войдите, чтобы искать")}</Link>
            ) : !sel ? (
              <>
                <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); run(); }}>
                  <input ref={input} className={`${field} winter-search-field min-w-0 flex-1`} value={q} onChange={(e) => setQ(e.target.value)} placeholder={L("UID Free Fire sau nickname", "UID Free Fire или ник")} />
                  <Button type="submit" variant="ghost" size="icon" className="winter-search-action" aria-label={L("Caută", "Поиск")} disabled={busy}>{busy ? <span>…</span> : winter ? <img src={searchIce} alt="" width={40} height={40} className="h-10 w-10 object-contain" /> : <Search className="h-5 w-5" />}</Button>
                </form>
                <p className="mt-2 text-xs text-muted-foreground">{L("Nickname: doar jucători EX GAMING. UID: orice jucător Free Fire.", "Ник: только игроки EX GAMING. UID: любой игрок Free Fire.")}</p>
                {recentIds.length > 0 && (
                  <section className="mt-4 border-t border-border pt-3" aria-label={L("ID-uri căutate recent", "Недавно найденные ID")}>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <h3 className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground"><History className="h-4 w-4 shrink-0" aria-hidden />{L("ID-uri căutate recent", "Недавно найденные ID")}</h3>
                      <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => updateRecentIds([])} aria-label={L("Șterge istoricul", "Очистить историю")} title={L("Șterge istoricul", "Очистить историю")}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                    <ul className="divide-y divide-border">
                      {recentIds.map((id) => (
                        <li key={id} className="flex min-w-0 items-center gap-1">
                          <Button type="button" variant="ghost" disabled={busy} className="h-10 min-w-0 flex-1 justify-start gap-2 px-1 text-sm" onClick={() => run(id)} aria-label={`${L("Caută ID", "Найти ID")} ${id}`}><span className="shrink-0 text-xs text-muted-foreground">ID</span><span className="truncate font-mono">{id}</span><ChevronRight className="ml-auto h-4 w-4 shrink-0 text-muted-foreground" /></Button>
                          <Button type="button" variant="ghost" size="icon" className="h-9 w-9 shrink-0 text-muted-foreground" onClick={() => updateRecentIds(recentIds.filter((entry) => entry !== id))} aria-label={`${L("Șterge ID", "Удалить ID")} ${id}`} title={L("Șterge din istoric", "Удалить из истории")}><X className="h-4 w-4" /></Button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {res && (
                  <ul className="mt-3 space-y-2">
                    {res.ffDown && <li className="text-xs text-destructive">{L("Datele Free Fire nu sunt disponibile momentan.", "Данные Free Fire сейчас недоступны.")}</li>}
                    {!res.results.length && <li className="text-sm text-muted-foreground">{L("Niciun jucător găsit.", "Игрок не найден.")}</li>}
                    {res.results.map((p) => {
                      const m = p.id ? meta[p.id] : undefined;
                      return (
                      <li key={p.id ?? p.uid} className="ff-search-result">
                        <div className="ff-search-game-row">
                          <button onClick={() => openPlayer(p)} className="ff-search-profile" aria-label={p.nickname ?? "—"}>
                            <span className="ff-search-avatar">
                              <StoredAvatar bucket="avatars" path={p.avatar} fallback={(p.nickname ?? "EX").slice(0, 2).toUpperCase()} className="ff-search-avatar-image" />
                              {m?.following && <Star className="ff-search-star" fill="currentColor" strokeWidth={1.5} aria-hidden />}
                              <PrimeBadge level={p.prime} size={32} className="ff-search-prime" />
                            </span>
                            <span className="ff-search-copy">
                              <b className="ff-search-name">{p.nickname ?? "—"}</b>
                              <span className="ff-search-details">
                                <PlayerClanName player={p} />
                                <span className="ff-search-level">{L("Nv.", "Ур.")}{p.level ?? "—"}</span>
                              </span>
                            </span>
                          </button>
                          {m && !m.self && (
                            <button onClick={() => quickFollow(p)} className="ff-search-follow" aria-pressed={m.following} aria-label={m.following ? L("Urmărești", "Подписан") : L("Urmărește", "Подписаться")}>
                              {m.following ? <UserCheck aria-hidden /> : <UserPlus aria-hidden />}
                            </button>
                          )}
                        </div>
                        {(m && !m.self || !p.registered) && (
                          <div className="ff-search-extras">
                            {m && !m.self && <button onClick={() => showMutual(p)} className="ff-search-mutual">
                              {m.mutual} {L("prieteni comuni", "общие друзья")} <ChevronRight aria-hidden />
                            </button>}
                            <span className={m?.online ? "ff-search-online" : "ff-search-offline"}>
                              {!p.registered ? L("Nu e în EX GAMING", "Не в EX GAMING") : m?.online ? L("Online", "Онлайн") : L("Offline", "Оффлайн")}
                            </span>
                          </div>
                        )}
                      </li>
                    ); })}
                  </ul>
                )}
              </>
            ) : (
              <div className="space-y-3 text-sm">
                <div className="flex items-center gap-3">
                  <StoredAvatar bucket="avatars" path={sel.avatar} fallback={(sel.nickname ?? "EX").slice(0, 2).toUpperCase()} className="h-16 w-16" />
                  <div className="min-w-0">
                    <p className="truncate font-display text-xl">{sel.nickname ?? "—"}</p>
                    <p className="text-xs">{sel.registered ? `✅ ${L("Înregistrat în EX GAMING", "Зарегистрирован в EX GAMING")}` : `❌ ${L("Neînregistrat în EX GAMING", "Не зарегистрирован в EX GAMING")}`}</p>
                  </div>
                </div>
                <dl className="grid grid-cols-2 gap-2">
                  {[["🆔 UID", sel.uid], [`⭐ ${L("Nivel", "Уровень")}`, sel.level], [`🌍 ${L("Regiune", "Регион")}`, sel.region], [`🏆 ${L("Clan", "Клан")}`, sel.clanName]].map(([k, v]) => (
                    <div key={String(k)} className="rounded-xl border border-border bg-card/60 p-2.5">
                      <dt className="text-xs text-muted-foreground">{k}</dt>
                      <dd className="truncate font-semibold">{v ?? "—"}</dd>
                    </div>
                  ))}
                </dl>
                {sel.registered ? (
                  detail && !detail.self && (
                    <div className="flex flex-wrap gap-2">
                      {friendLabel && <span className={btnGhost}>{friendLabel}</span>}
                      {(!f || f.status === "rejected") && (
                        <button className={btnSm} onClick={async () => {
                          const r = await addFriend({ data: { id: sel.id! } });
                          if (r.ok) toast.success(L("Cerere trimisă", "Заявка отправлена"));
                          else toast.error(L("Nu s-a putut trimite", "Не удалось отправить"));
                          openPlayer(sel);
                        }}>➕ {L("Adaugă prieten", "Добавить в друзья")}</button>
                      )}
                      {f?.status === "pending" && f.incoming && [true, false].map((accept) => (
                        <button key={String(accept)} className={accept ? btnSm : btnGhost} onClick={async () => {
                          await respond({ data: { friendshipId: f.id, accept } });
                          openPlayer(sel);
                        }}>{accept ? L("Acceptă prietenia", "Принять дружбу") : L("Respinge", "Отклонить")}</button>
                      ))}
                      {sel.clanId && (
                        <Link to="/clan/$id" params={{ id: sel.clanId }} className={btnGhost} onClick={() => setOpen(false)}>🏆 {L("Vezi clanul", "Открыть клан")}</Link>
                      )}
                    </div>
                  )
                ) : (
                  <button className={btn} onClick={() => share(`${L("Intră în EX GAMING", "Заходи в EX GAMING")}: ${window.location.origin}/auth`)}>
                    {L("Invită în EX GAMING", "Пригласить в EX GAMING")}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
