import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { prepareImage, uploadImage, useSignedUrl } from "@/lib/storage";
import { EmptyState } from "@/components/exg/AppFrame";
import { BackButton } from "@/components/exg/BackButton";
import { ChatPlaneIcon } from "@/components/exg/icons";
import { StoredAvatar } from "@/components/exg/Img";
import { RoleBadge, type ClanRank } from "@/components/exg/RoleBadge";
import { Button } from "@/components/ui/button";
import { Paperclip, Smile, Send } from "lucide-react";

type Msg = Database["public"]["Tables"]["messages"]["Row"];
type Author = { id: string; ff_nickname: string | null; avatar_url: string | null };

export const Route = createFileRoute("/mesaje")({
  head: () => ({
    meta: [
      { title: "Chatul clanului — EX GAMING" },
      { name: "description", content: "Chatul de grup privat al clanului tău, doar pentru membrii verificați." },
      { property: "og:title", content: "Chatul clanului — EX GAMING" },
      { property: "og:description", content: "Chatul de grup privat al clanului tău, doar pentru membrii verificați." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Messages,
});

const EMOJI = ["😀", "😂", "😍", "😎", "🔥", "👍", "👏", "🙏", "💪", "🎉", "🏆", "💎", "❤️", "😢", "😡", "🤝", "✅", "⚔️", "🎯", "👑"];

function Messages() {
  const { t } = useI18n();
  const { ready, userId, membership } = useAuth();
  if (!ready) return <MessagesHeader />;
  const active = membership?.status === "active" && membership.clan?.status === "approved";
  if (!userId || !active)
    return (
      <div className="flex h-full flex-col">
        <MessagesHeader />
        <main className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 overflow-y-auto px-4 py-6">
          <ChatPlaneIcon className="h-16 w-16 text-secondary" />
          <EmptyState title={membership?.status === "pending" ? t("pendingJoin") : t("chatLocked")} />
          {!userId ? (
            <Link to="/auth" search={{ next: "/mesaje" }} className="text-sm text-secondary">
              {t("signIn")}
            </Link>
          ) : (
            <Link to="/clanuri" className="text-sm text-secondary">
              {t("clans")} ›
            </Link>
          )}
        </main>
      </div>
    );
  return <ChatRoom clanId={membership!.clan_id} />;
}

function MessagesHeader() {
  const { t } = useI18n();
  return (
    <header className="flex shrink-0 items-center gap-3 border-b border-border bg-background/90 px-3 pb-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))] backdrop-blur">
      <BackButton />
      <h1 className="min-w-0 text-base">{t("messages")}</h1>
    </header>
  );
}

function ChatImage({ path }: { path: string }) {
  const url = useSignedUrl("chat-images", path);
  return url ? (
    <a href={url} target="_blank" rel="noreferrer">
      <img src={url} alt="" className="mt-1 max-h-72 rounded-xl object-cover" />
    </a>
  ) : (
    <div className="mt-1 h-40 w-56 animate-pulse rounded-xl bg-muted" />
  );
}

function ChatRoom({ clanId }: { clanId: string }) {
  const { t, lang } = useI18n();
  const { userId, membership, isAdmin } = useAuth();
  const clan = membership!.clan!;
  const isMod = clan.leader_id === userId || isAdmin;
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [authors, setAuthors] = useState<Record<string, Author>>({});
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<Msg | null>(null);
  const [editing, setEditing] = useState<Msg | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const stick = useRef(true);

  const loadAuthors = useCallback(
    async (ids: string[]) => {
      const missing = [...new Set(ids)].filter((id) => !authors[id]);
      if (!missing.length) return;
      const { data } = await supabase.from("profiles").select("id, ff_nickname, avatar_url").in("id", missing);
      if (data) setAuthors((a) => ({ ...a, ...Object.fromEntries(data.map((p) => [p.id, p])) }));
    },
    [authors],
  );

  const [roles, setRoles] = useState<Record<string, string>>({});
  useEffect(() => {
    supabase.from("clan_members").select("user_id, role").eq("clan_id", clanId).eq("status", "active").then(({ data }) => {
      if (data) setRoles(Object.fromEntries(data.map((r) => [r.user_id, r.role])));
    });
  }, [clanId]);
  const rankOf = (uid: string): ClanRank =>
    uid === clan.leader_id ? "leader" : roles[uid] === "coleader" ? "coleader" : roles[uid] === "officer" ? "officer" : "member";

  const markRead = useCallback(() => {
    if (userId) supabase.from("clan_members").update({ last_read_at: new Date().toISOString() }).eq("clan_id", clanId).eq("user_id", userId).then(() => {});
  }, [clanId, userId]);

  useEffect(() => {
    let live = true;
    (async () => {
      const { data } = await supabase.from("messages").select("*").eq("clan_id", clanId).order("created_at", { ascending: false }).limit(60);
      if (!live) return;
      const list = (data ?? []).reverse();
      setMsgs(list);
      setHasMore((data ?? []).length === 60);
      setLoading(false);
      loadAuthors(list.map((m) => m.user_id));
      markRead();
    })();
    const ch = supabase
      .channel(`chat-${clanId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages", filter: `clan_id=eq.${clanId}` }, (p) => {
        if (p.eventType === "INSERT") {
          const m = p.new as Msg;
          setMsgs((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m]));
          loadAuthors([m.user_id]);
          markRead();
          if (m.user_id !== userId && document.hidden && typeof Notification !== "undefined" && Notification.permission === "granted") {
            new Notification(`${clan.name ?? "EX GAMING"} — ${t("newMessage")}`, { body: m.body ?? t("photo") });
          }
        } else if (p.eventType === "UPDATE") {
          const m = p.new as Msg;
          setMsgs((cur) => cur.map((x) => (x.id === m.id ? m : x)));
        }
      })
      .subscribe();
    return () => {
      live = false;
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clanId]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [msgs]);

  const loadOlder = async () => {
    const first = msgs[0];
    if (!first) return;
    const el = scroller.current;
    const prevH = el?.scrollHeight ?? 0;
    const { data } = await supabase.from("messages").select("*").eq("clan_id", clanId).lt("created_at", first.created_at).order("created_at", { ascending: false }).limit(60);
    const older = (data ?? []).reverse();
    setHasMore((data ?? []).length === 60);
    stick.current = false;
    setMsgs((cur) => [...older, ...cur]);
    loadAuthors(older.map((m) => m.user_id));
    requestAnimationFrame(() => el && (el.scrollTop = el.scrollHeight - prevH));
  };

  const send = async (imagePath?: string) => {
    const body = text.trim();
    if (!body && !imagePath) return;
    setSending(true);
    stick.current = true;
    try {
      if (editing && !imagePath) {
        const { error } = await supabase.from("messages").update({ body }).eq("id", editing.id);
        if (error) throw error;
        setEditing(null);
      } else {
        const { data, error } = await supabase
          .from("messages")
          .insert({ clan_id: clanId, user_id: userId!, body: body || null, image_path: imagePath ?? null, reply_to: replyTo?.id ?? null })
          .select()
          .single();
        if (error) throw error;
        setMsgs((cur) => (cur.some((x) => x.id === data.id) ? cur : [...cur, data]));
        setReplyTo(null);
      }
      setText("");
      setEmojiOpen(false);
    } catch (e) {
      toast.error(e instanceof Error && e.message.includes("rate_limited") ? t("rateLimited") : t("error"));
    } finally {
      setSending(false);
    }
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const blob = await prepareImage(f, 5);
    if (!blob) { toast.error(t("photoTooBig")); return; }
    const path = await uploadImage("chat-images", clanId, blob);
    if (!path) { toast.error(t("error")); return; }
    await send(path);
  };

  const act = async (m: Msg, a: "reply" | "edit" | "delete" | "copy" | "pin" | "report") => {
    setMenu(null);
    if (a === "reply") setReplyTo(m), setEditing(null);
    if (a === "edit") setEditing(m), setReplyTo(null), setText(m.body ?? "");
    if (a === "copy" && m.body) navigator.clipboard.writeText(m.body).then(() => toast.success(t("copied")));
    if (a === "delete") await supabase.from("messages").update({ deleted: true }).eq("id", m.id);
    if (a === "pin") await supabase.from("messages").update({ pinned: !m.pinned }).eq("id", m.id);
    if (a === "report") {
      const { error } = await supabase.from("message_reports").insert({ message_id: m.id, reporter_id: userId! });
      toast[error ? "error" : "success"](error ? t("error") : t("reported"));
    }
  };

  const pinnedMsg = [...msgs].reverse().find((m) => m.pinned && !m.deleted);
  const time = (s: string) => new Date(s).toLocaleTimeString(lang === "ru" ? "ru-RU" : "ro-RO", { hour: "2-digit", minute: "2-digit" });
  const day = (s: string) => new Date(s).toLocaleDateString(lang === "ru" ? "ru-RU" : "ro-RO", { day: "numeric", month: "long" });

  return (
    <div className="flex h-full flex-col">
      <header className="flex shrink-0 items-center gap-3 border-b border-border bg-background/90 px-3 pb-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))] backdrop-blur">
        <BackButton />
        <StoredAvatar bucket="clan-logos" path={clan.logo_url} fallback={clan.name ?? "CL"} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base">{clan.name ?? t("clanChat")}</h1>
          <p className="text-xs text-muted-foreground">{t("clanChat")}</p>
        </div>
      </header>
      {(pinnedMsg || clan.announcement) && (
        <div className="border-b border-border bg-card/80 px-4 py-2 text-xs">
          <span className="text-primary">📌 {t("pinned")}: </span>
          <span className="line-clamp-1">{pinnedMsg?.body ?? (pinnedMsg ? t("photo") : clan.announcement)}</span>
        </div>
      )}
      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain px-3 py-3"
        onClick={() => setMenu(null)}
      >
        {hasMore && (
          <button onClick={loadOlder} className="mx-auto block rounded-full bg-card px-3 py-1 text-xs text-muted-foreground">
            ↑
          </button>
        )}
        {loading && <p className="text-center text-sm text-muted-foreground">{t("loading")}</p>}
        {!loading && msgs.length === 0 && <p className="pt-10 text-center text-sm text-muted-foreground">{t("noMessages")}</p>}
        {msgs.map((m, i) => {
          const mine = m.user_id === userId;
          const a = authors[m.user_id];
          const prev = msgs[i - 1];
          const newDay = !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString();
          const grouped = !newDay && prev?.user_id === m.user_id;
          const quoted = m.reply_to ? msgs.find((x) => x.id === m.reply_to) : null;
          const rank = rankOf(m.user_id);
          return (
            <div key={m.id}>
              {newDay && <p className="my-2 text-center text-[11px] text-muted-foreground">{day(m.created_at)}</p>}
              <div className={`flex items-end gap-2 ${mine ? "flex-row-reverse" : ""} ${grouped ? "" : "mt-2"}`}>
                {grouped ? <span className="w-8 shrink-0" /> : <StoredAvatar bucket="avatars" path={a?.avatar_url} fallback={a?.ff_nickname ?? "?"} className={`h-8 w-8 ${rank === "leader" ? "ring-2 ring-gold" : ""}`} />}
                <div className="relative max-w-[78%]">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!m.deleted) setMenu(menu === m.id ? null : m.id);
                    }}
                    className={`block w-full rounded-2xl px-3 py-2 text-left text-sm ${mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-card"} ${m.pinned ? "ring-1 ring-gold" : ""}`}
                  >
                    {!grouped && (
                      <div className={`mb-0.5 flex flex-col ${mine ? "items-end" : ""}`}>
                        <p className={`break-all text-xs font-semibold ${mine ? "text-primary-foreground" : "text-secondary"}`}>{a?.ff_nickname ?? "…"}</p>
                        <RoleBadge rank={rank} className={mine && rank !== "leader" ? "!text-primary-foreground/80" : ""} />
                      </div>
                    )}
                    {quoted && (
                      <p className={`mb-1 line-clamp-2 border-l-2 pl-2 text-xs opacity-80 ${mine ? "border-primary-foreground" : "border-primary"}`}>
                        {authors[quoted.user_id]?.ff_nickname}: {quoted.deleted ? t("deletedMsg") : (quoted.body ?? t("photo"))}
                      </p>
                    )}
                    {m.deleted ? (
                      <i className="opacity-70">{t("deletedMsg")}</i>
                    ) : (
                      <>
                        {m.image_path && <ChatImage path={m.image_path} />}
                        {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
                      </>
                    )}
                    <span className="mt-0.5 block text-right text-[10px] opacity-70">
                      {m.edited_at && !m.deleted && `${t("edited")} · `}
                      {time(m.created_at)}
                    </span>
                  </button>
                  {menu === m.id && (
                    <div className={`absolute z-20 mt-1 w-44 overflow-hidden rounded-xl border border-border bg-popover text-sm shadow-lg ${mine ? "right-0" : "left-0"}`}>
                      {(
                        [
                          ["reply", true],
                          ["copy", !!m.body],
                          ["edit", mine && !!m.body],
                          ["pin", isMod],
                          ["delete", mine || isMod],
                          ["report", !mine],
                        ] as const
                      )
                        .filter(([, ok]) => ok)
                        .map(([k]) => (
                          <button key={k} onClick={() => act(m, k)} className={`block w-full px-4 py-2.5 text-left hover:bg-muted ${k === "delete" || k === "report" ? "text-destructive" : ""}`}>
                            {k === "pin" ? (m.pinned ? t("unpin") : t("pin")) : t(k)}
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {(replyTo || editing) && (
        <div className="flex items-center gap-2 border-t border-border bg-card px-4 py-2 text-xs">
          <span className="text-primary">{editing ? t("editing") : `${t("replyingTo")} ${authors[replyTo!.user_id]?.ff_nickname ?? ""}`}</span>
          <span className="min-w-0 flex-1 truncate text-muted-foreground">{(editing ?? replyTo)!.body ?? t("photo")}</span>
          <button onClick={() => (setReplyTo(null), setEditing(null), editing && setText(""))} aria-label={t("cancel")}>
            ✕
          </button>
        </div>
      )}
      {emojiOpen && (
        <div className="mx-auto grid w-[calc(100%-2rem)] max-w-sm shrink-0 grid-cols-5 gap-1 rounded-lg border border-border bg-card px-3 py-2 text-xl sm:grid-cols-10">
          {EMOJI.map((e) => (
            <button key={e} onClick={() => setText((v) => v + e)}>
              {e}
            </button>
          ))}
        </div>
      )}
      <form
        className="nav-bar mx-auto mb-[calc(0.75rem+env(safe-area-inset-bottom))] mt-2 grid w-[calc(100%-2rem)] max-w-sm shrink-0 grid-cols-[2rem_minmax(0,1fr)_2rem_2rem] items-center gap-1 rounded-2xl p-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <Button type="button" variant="ghost" size="icon" onClick={() => fileRef.current?.click()} className="h-8 w-8 shrink-0 text-muted-foreground" aria-label={t("photo")} title={t("photo")}>
          <Paperclip />
        </Button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => (onFile(e.target.files?.[0]), (e.target.value = ""))} />
        <textarea
          rows={1}
          value={text}
          maxLength={2000}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          placeholder={t("writeMessage")}
          className="h-9 max-h-24 min-h-9 w-full min-w-0 resize-none rounded-xl border border-border bg-card px-2 py-1.5 text-base leading-5 outline-none focus:border-primary"
        />
        <Button type="button" variant="ghost" size="icon" onClick={() => setEmojiOpen((v) => !v)} className="h-8 w-8 shrink-0 text-gold" aria-label="Emoji" title="Emoji" aria-expanded={emojiOpen}>
          <Smile />
        </Button>
        <Button type="submit" size="icon" disabled={sending || !text.trim()} className="h-8 w-8 shrink-0 rounded-full" aria-label="Send" title="Send">
          <Send />
        </Button>
      </form>
    </div>
  );
}
