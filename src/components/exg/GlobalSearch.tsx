import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { getPlayer, searchPlayers, sendFriendRequest, respondFriendRequest, type PublicPlayer } from "@/lib/players.functions";
import { StoredAvatar } from "./Img";
import { FfProfileDialog } from "./FfProfile";
import { btn, btnGhost, btnSm, field } from "./ui";
import { Button } from "@/components/ui/button";
import searchIce from "@/assets/winter-search-icon.png";
import { Search } from 'lucide-react';
import { useWinter } from '@/lib/season-provider';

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
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ results: PublicPlayer[]; ffDown: boolean } | null>(null);
  const [sel, setSel] = useState<PublicPlayer | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [showProfile, setShowProfile] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const run = async () => {
    if (q.trim().length < 2) return;
    setBusy(true);
    setSel(null);
    try {
      setRes(await search({ data: { q } }));
    } catch {
      toast.error(L("Eroare la căutare", "Ошибка поиска"));
    } finally {
      setBusy(false);
    }
  };

  const openPlayer = async (p: PublicPlayer) => {
    setSel(p);
    setDetail(null);
    setShowProfile(true);
    if (p.id) setDetail(await fetchPlayer({ data: { id: p.id } }));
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
            {!userId ? (
              <Link to="/auth" search={{ next: "/" }} className={`${btn} block text-center`} onClick={() => setOpen(false)}>{L("Intră în cont pentru a căuta", "Войдите, чтобы искать")}</Link>
            ) : !sel ? (
              <>
                <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); run(); }}>
                  <input ref={input} className={`${field} winter-search-field min-w-0 flex-1`} value={q} onChange={(e) => setQ(e.target.value)} placeholder={L("UID Free Fire sau nickname", "UID Free Fire или ник")} />
                  <Button type="submit" variant="ghost" size="icon" className="winter-search-action" aria-label={L("Caută", "Поиск")} disabled={busy}>{busy ? <span>…</span> : winter ? <img src={searchIce} alt="" width={40} height={40} className="h-10 w-10 object-contain" /> : <Search className="h-5 w-5" />}</Button>
                </form>
                <p className="mt-2 text-xs text-muted-foreground">{L("Nickname: doar jucători EX GAMING. UID: orice jucător Free Fire.", "Ник: только игроки EX GAMING. UID: любой игрок Free Fire.")}</p>
                {res && (
                  <ul className="mt-3 space-y-2">
                    {res.ffDown && <li className="text-xs text-destructive">{L("Datele Free Fire nu sunt disponibile momentan.", "Данные Free Fire сейчас недоступны.")}</li>}
                    {!res.results.length && <li className="text-sm text-muted-foreground">{L("Niciun jucător găsit.", "Игрок не найден.")}</li>}
                    {res.results.map((p) => (
                      <li key={p.id ?? p.uid}>
                        <button onClick={() => openPlayer(p)} className="flex w-full items-center gap-3 rounded-xl border border-border bg-card/60 p-3 text-left text-sm hover:border-primary">
                          <StoredAvatar bucket="avatars" path={p.avatar} fallback={(p.nickname ?? "EX").slice(0, 2).toUpperCase()} className="h-10 w-10" />
                          <span className="min-w-0 flex-1">
                            <b className="block truncate">🎮 {p.nickname ?? "—"}</b>
                            <span className="block text-xs text-muted-foreground">🆔 {p.uid ?? "—"} · ⭐ {p.level ?? "—"} · 🌍 {p.region ?? "—"}</span>
                            <span className="block text-xs">{p.registered ? `✅ ${L("Înregistrat în EX GAMING", "Зарегистрирован в EX GAMING")}` : `❌ ${L("Neînregistrat în EX GAMING", "Не зарегистрирован в EX GAMING")}`}</span>
                          </span>
                        </button>
                      </li>
                    ))}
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
