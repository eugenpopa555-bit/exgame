import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "@tanstack/react-router";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Heart,
  MessageCircle,
  Repeat2,
  Plus,
  X,
  Image,
  Film,
  Send,
  MoreHorizontal,
  Flag,
  UserX,
  Trash2,
  ArrowLeft,
  Bell,
  Pencil,
  MoreVertical,
  Eye,
  Music2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { ReadFailure } from './ReadFailure';
import { useI18n } from "@/lib/i18n";
import {
  actSocial,
  beginSocial,
  publishSocial,
  readSocial,
  readSocialComments,
  deleteSocialComment,
  readLikedSocial,
  editSocial,
  likeSocialComment,
} from "@/lib/social.functions";
import { socialUpload, socialMime, socialFileMime, type SocialItem, type SocialAuthor, type SocialComment } from "@/lib/social";
import { getPlayer, sendFriendRequest } from "@/lib/players.functions";
import { getFollowState, setPlayerFollow } from "@/lib/following.functions";
import { StoredAvatar } from "./Img";
import { useFfProfile } from "./FfProfile";
import { useNotifications } from "@/lib/notifications";
import { resumableUpload } from "@/lib/resumable-upload";
import { startUpload, uploadBusy } from "@/lib/upload-queue";
import { UploadProgressRow } from "./UploadProgress";
import { ShareButton } from "./SocialShare";
import { captureRepostPreview } from "@/lib/social-repost";
import { manageSocialPlayback } from "@/lib/social-playback";
const words = {
  ro: {
    news: "Știri",
    forYou: "Pentru tine",
    publish: "Publică",
    story: "Story",
    post: "Postare",
    close: "Închide",
    empty: "Nicio postare încă",
    noStories: "Niciun story acum",
    description: "Adaugă o descriere",
    comments: "Comentarii",
    comment: "Adaugă un comentariu…",
    like: "Apreciază",
    repost: "Repostează",
    friend: "Adaugă în prieteni",
    pending: "Cerere trimisă",
    friends: "Prieteni",
    report: "Raportează",
    block: "Blochează autorul",
    remove: "Șterge",
    more: "Mai multe",
    unavailable: "Conținutul a expirat sau nu mai este disponibil",
    next: "Mai multe postări",
    cancel: "Anulează",
    error: "Nu s-a putut salva",
    sent: "Publicat",
    own: "Povestea ta",
    previousStory: "Story anterior",
    nextStory: "Story următor",
    notifications: "Notificări",
    liked: "Postări apreciate",
    noLiked: "Nu ai apreciat încă nicio postare",
    swipeGuide: "Trage în dreapta pentru a răspunde la comentariu",
    dontRemind: "Nu-mi mai aminti",
    ok: "Am înțeles",
    reply: "Răspunde",
    edit: "Editează",
    save: "Salvează",
    edited: "editat",
  },
  ru: {
    news: "Новости",
    forYou: "Для тебя",
    publish: "Опубликовать",
    story: "История",
    post: "Публикация",
    close: "Закрыть",
    empty: "Пока нет публикаций",
    noStories: "Пока нет историй",
    description: "Добавить описание",
    comments: "Комментарии",
    comment: "Добавить комментарий…",
    like: "Нравится",
    repost: "Репост",
    friend: "Добавить в друзья",
    pending: "Заявка отправлена",
    friends: "Друзья",
    report: "Пожаловаться",
    block: "Заблокировать автора",
    remove: "Удалить",
    more: "Ещё",
    unavailable: "Контент истёк или больше недоступен",
    next: "Ещё публикации",
    cancel: "Отмена",
    error: "Не удалось сохранить",
    sent: "Опубликовано",
    own: "Твоя история",
    previousStory: "Предыдущая история",
    nextStory: "Следующая история",
    notifications: "Уведомления",
    liked: "Понравившиеся публикации",
    noLiked: "Вы ещё не отметили ни одной публикации",
    swipeGuide: "Проведите вправо, чтобы ответить на комментарий",
    dontRemind: "Больше не напоминать",
    ok: "Понятно",
    reply: "Ответить",
    edit: "Изменить",
    save: "Сохранить",
    edited: "изменено",
  },
};
function useWords() {
  return words[useI18n().lang];
}
export function SocialMedia({
  item,
  open = false,
  onOpen,
  onEnded,
  paused,
  onProgress,
}: {
  item: SocialItem;
  open?: boolean;
  onOpen?: () => void;
  onEnded?: () => void;
  paused?: boolean;
  onProgress?: ((fraction: number) => void) | undefined;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [signatureAttempt, setSignatureAttempt] = useState(0);
  const [portrait, setPortrait] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const pauseIntent = useRef(paused);
  const playback = useRef<ReturnType<typeof manageSocialPlayback> | null>(null);
  pauseIntent.current = paused;
  const text = useWords();
  useEffect(() => {
    let live = true;
    setUrl(null);
    setFailed(false);
    supabase.storage
      .from("social-media")
      .createSignedUrl(item.path, 3600)
      .then(({ data, error }) => {
        if (live) {
          setUrl(data?.signedUrl ?? null);
          setFailed(!!error || !data?.signedUrl);
        }
      }).catch(() => { if (live) setFailed(true); });
    return () => {
      live = false;
    };
  }, [item.path, signatureAttempt]);
  useEffect(() => {
    const el = ref.current;
    const container = box.current;
    if (!el || !container || !url) return;
    const controller = manageSocialPlayback(el, container, () => !!pauseIntent.current, open);
    playback.current = controller;
    return () => {
      controller.dispose();
      playback.current = null;
    };
  }, [url, open]);
  useEffect(() => {
    playback.current?.sync();
  }, [paused, url]);
  return (
    <div ref={box} data-social-media={item.id} className={`social-media ${open ? "social-media-open" : ""} ${portrait ? "is-portrait" : ""}`}>
      {url && !failed ? (
        item.mime.startsWith("video/") ? (
          <video
            ref={ref}
            crossOrigin="anonymous"
            src={url}
            muted={false}
            playsInline
            loop={!onEnded}
            onEnded={onEnded}
            preload="none"
            onTimeUpdate={onProgress ? (e) => { const v = e.currentTarget; if (v.duration) onProgress(v.currentTime / v.duration); } : undefined}
            onClick={onOpen}
            onLoadedMetadata={(e) => setPortrait(e.currentTarget.videoHeight > e.currentTarget.videoWidth * 1.1)}
            onError={() => setFailed(true)}
          />
        ) : (
          <img crossOrigin="anonymous" src={url} alt={item.description || text.post} onClick={onOpen} loading="lazy" onError={() => setFailed(true)} onLoad={(e) => setPortrait(e.currentTarget.naturalHeight > e.currentTarget.naturalWidth * 1.1)} />
        )
      ) : (
        failed ? <div onPointerDown={event => event.stopPropagation()} onPointerUp={event => event.stopPropagation()}><ReadFailure onRetry={() => setSignatureAttempt(value => value + 1)}/></div> : <span className="text-muted-foreground text-sm">…</span>
      )}
    </div>
  );
}
function DoubleTapLike({ item, children }: { item: SocialItem; children: React.ReactNode }) {
  const act = useServerFn(actSocial);
  const qc = useQueryClient();
  const last = useRef(0);
  const [burst, setBurst] = useState(0);
  return (
    <div
      className="relative"
      onClickCapture={() => {
        const now = Date.now();
        if (now - last.current < 350) {
          last.current = 0;
          setBurst((b) => b + 1);
          if (!item.liked)
            act({ data: { id: item.id, action: "like" } })
              .then(() => qc.invalidateQueries({ queryKey: ["social"] }))
              .catch(() => {});
        } else last.current = now;
      }}
    >
      {children}
      {burst > 0 && (
        <Heart
          key={burst}
          aria-hidden
          size={110}
          fill="currentColor"
          className="social-like-burst pointer-events-none absolute left-1/2 top-1/2 text-destructive"
        />
      )}
    </div>
  );
}
export function SocialAuthorRow({
  author,
  showFriend = true,
}: {
  author: SocialAuthor;
  showFriend?: boolean;
}) {
  const text = useWords();
  const { userId } = useAuth();
  const profile = useFfProfile();
  const send = useServerFn(sendFriendRequest);
  const [busy, setBusy] = useState(false);
  const q = useQuery({
    queryKey: ["social-friend", author.id, userId],
    enabled: showFriend && !!userId && author.id !== userId,
    queryFn: () => getPlayer({ data: { id: author.id } }),
  });
  const f = q.data?.friendship;
  const { lang } = useI18n();
  const followFn = useServerFn(setPlayerFollow);
  const fq = useQuery({
    queryKey: ["social-follow", author.id, userId],
    enabled: showFriend && !!userId && author.id !== userId,
    queryFn: () => getFollowState({ data: { userId: author.id } }),
  });
  const needsFollow = !!fq.data && !fq.data.following && !fq.data.self;
  return (
    <div className="social-author">
      <Button
        variant="ghost"
        className="h-auto min-w-0 flex-1 justify-start gap-3 px-0"
        onClick={() => profile.open({ userId: author.id, nickname: author.nickname })}
      >
        <StoredAvatar
          bucket="avatars"
          path={author.avatar}
          fallback={author.nickname ?? "EX"}
          className="h-11 w-11 shrink-0"
        />
        <span className="min-w-0 text-left">
          <strong className="block truncate text-gold">{author.nickname ?? "EX GAMING"}</strong>
          <span className="block truncate text-xs text-muted-foreground">
            {author.clanName ?? "EX GAMING"} · Nv.{author.level ?? "—"}
          </span>
        </span>
      </Button>
      {showFriend && needsFollow && (
        <Button
          size="sm"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await followFn({ data: { userId: author.id, follow: true } });
              await fq.refetch();
            } catch {
              toast.error(text.error);
            } finally {
              setBusy(false);
            }
          }}
        >
          {lang === "ru" ? "Подписаться" : "Abonează-te"}
        </Button>
      )}
      {showFriend && author.id !== userId && !needsFollow && fq.isFetched && (
        <Button
          variant="outline"
          size="sm"
          disabled={busy || !q.data || (!!f && f.status !== "rejected")}
          onClick={async () => {
            setBusy(true);
            try {
              const r = await send({ data: { id: author.id } });
              if (!r.ok) throw new Error();
              await q.refetch();
            } catch {
              toast.error(text.error);
            } finally {
              setBusy(false);
            }
          }}
        >
          {f?.status === "accepted"
            ? text.friends
            : f?.status === "pending"
              ? text.pending
              : text.friend}
        </Button>
      )}
      {profile.node}
    </div>
  );
}
export function SocialActions({
  item,
  vertical = false,
}: {
  item: SocialItem;
  vertical?: boolean;
}) {
  const text = useWords();
  const act = useServerFn(actSocial);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  async function toggle(action: "like" | "repost") {
    setBusy(true);
    try {
      const preview = action === "repost" && !item.reposted ? await captureRepostPreview(item.id) : undefined;
      await act({ data: { id: item.id, action, preview } });
      await qc.invalidateQueries({ queryKey: ["social"] });
    } catch {
      toast.error(text.error);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={`social-actions ${vertical ? "social-actions-vertical" : ""}`}>
      <Button
        variant="ghost"
        disabled={busy}
        aria-label={text.like}
        aria-pressed={item.liked}
        className={item.liked ? "text-destructive" : ""}
        onClick={() => toggle("like")}
      >
        <Heart fill={item.liked ? "currentColor" : "none"} />
        <span>{item.likes}</span>
      </Button>
      <Button
        variant="ghost"
        aria-label={text.comments}
        onClick={() => setCommentsOpen(true)}
      >
        <MessageCircle />
        <span>{item.comments}</span>
      </Button>
      <Button
        variant="ghost"
        disabled={busy}
        aria-label={text.repost}
        aria-pressed={item.reposted}
        className={item.reposted ? "text-secondary" : ""}
        onClick={() => toggle("repost")}
      >
        <Repeat2 />
        <span>{item.reposts}</span>
      </Button>
      <ShareButton kind={item.kind === "story" ? "story" : "postare"} id={item.id} />
      {commentsOpen && createPortal(
        <SocialComments id={item.id} onClose={() => setCommentsOpen(false)} />,
        document.body,
      )}
    </div>
  );
}
export function SocialMenu({ item }: { item: SocialItem }) {
  const text = useWords();
  const { userId } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const act = useServerFn(actSocial);
  const edit = useServerFn(editSocial);
  const qc = useQueryClient();
  async function saveEdit() {
    if (draft === null) return;
    setBusy(true);
    try {
      await edit({ data: { target: "post", id: item.id, body: draft } });
      setOpen(false);
      setDraft(null);
      await qc.invalidateQueries({ queryKey: ["social"] });
    } catch {
      toast.error(text.error);
    } finally {
      setBusy(false);
    }
  }
  async function action(value: "delete" | "report" | "block") {
    setBusy(true);
    try {
      await act({ data: { id: item.id, action: value, body: reason ?? "" } });
      setOpen(false);
      setReason(null);
      await qc.invalidateQueries({ queryKey: ["social"] });
    } catch {
      toast.error(text.error);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button variant="ghost" size="icon" aria-label={text.more} onClick={() => setOpen(true)}>
        <MoreHorizontal />
      </Button>
      {open && (
        <div className="social-dialog-shade">
          <section role="dialog" aria-modal="true" aria-label={text.more} className="social-choice">
            <Button
              variant="ghost"
              size="icon"
              aria-label={text.close}
              className="self-end"
              onClick={() => {
                setOpen(false);
                setReason(null);
                setDraft(null);
              }}
            >
              <X />
            </Button>
            {draft !== null ? (
              <>
                <textarea
                  aria-label={text.edit}
                  maxLength={2200}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  className="min-h-28 rounded border border-border bg-background p-3"
                />
                <Button disabled={busy} onClick={saveEdit}>
                  {text.save}
                </Button>
              </>
            ) : reason !== null ? (
              <>
                <textarea
                  aria-label={text.report}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="rounded border border-border bg-background p-3"
                />
                <Button disabled={busy || !reason.trim()} onClick={() => action("report")}>
                  {text.report}
                </Button>
              </>
            ) : item.author.id === userId ? (
              <>
                {item.kind === "post" && (
                  <Button variant="outline" onClick={() => setDraft(item.description ?? "")}>
                    <Pencil />
                    {text.edit}
                  </Button>
                )}
                <Button variant="destructive" disabled={busy} onClick={() => action("delete")}>
                  <Trash2 />
                  {text.remove}
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" onClick={() => setReason("")}>
                  <Flag />
                  {text.report}
                </Button>
                <Button variant="destructive" disabled={busy} onClick={() => action("block")}>
                  <UserX />
                  {text.block}
                </Button>
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}
export function SocialComposer() {
  const text = useWords();
  const qc = useQueryClient();
  const [choice, setChoice] = useState(false);
  const [kind, setKind] = useState<"story" | "post">("post");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [draft, setDraft] = useState<{ id: string; path: string } | null>(null);
  const [uploaded, setUploaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [intro, setIntro] = useState(false);
  const [hideIntro, setHideIntro] = useState(false);
  useEffect(() => {
    if (localStorage.getItem("exg-post-guide-off") !== "1") setIntro(true);
  }, []);
  function closeIntro() {
    if (hideIntro) localStorage.setItem("exg-post-guide-off", "1");
    setIntro(false);
  }
  const input = useRef<HTMLInputElement>(null);
  const begin = useServerFn(beginSocial);
  const publish = useServerFn(publishSocial);
  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  function choose(k: "story" | "post") {
    setKind(k);
    setChoice(false);
    setDescription("");
    if (input.current) {
      input.current.value = "";
      input.current.click();
    }
  }
  async function submit() {
    if (!file || busy) return;
    if (uploadBusy()) { toast.error("Așteaptă să se termine încărcarea curentă"); return; }
    const f = file, k = kind, desc = k === "post" ? description : "";
    const mime = socialFileMime(f);
    setFile(null);
    setDraft(null);
    setUploaded(false);
    startUpload({
      kind: k,
      file: f,
      video: mime.startsWith("video/"),
      run: async (signal, onPct, onPublishing) => {
        const data = await begin({ data: { kind: k, mime: socialMime.parse(mime), bytes: f.size } });
        if (signal.aborted) throw new Error("aborted");
        await resumableUpload("social-media", data.path, f, mime, onPct, signal);
        onPublishing();
        await publish({ data: { id: data.id, kind: k, description: desc } });
      },
      onDone: () => { void qc.invalidateQueries({ queryKey: ["social"] }); toast.success(text.sent); },
      onError: () => toast.error(text.error),
    });
  }
  return (
    <>
      {intro && (
        <div
          role="dialog"
          aria-label="Ghid postare"
          className="fixed inset-0 z-[90] flex flex-col items-center justify-center gap-4 bg-background/90 px-8 text-center backdrop-blur-sm animate-in fade-in"
        >
          <p className="font-display text-xl text-foreground">Încearcă să postezi un video!</p>
          <p className="text-base text-muted-foreground">
            Acumulând <b className="text-primary">100 LIKE</b> primești{" "}
            <b className="text-primary">1 VOUCHER</b> pe o săptămână 🙂
          </p>
          <p className="text-sm text-muted-foreground">Apasă pe ➕ de sus ca să pui story sau postare.</p>
          <label className="mt-1 flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              className="h-5 w-5 accent-primary"
              checked={hideIntro}
              onChange={(e) => setHideIntro(e.target.checked)}
            />
            Nu-mi mai arăta
          </label>
          <Button className="mt-2 w-48 rounded-full" onClick={closeIntro}>
            Am înțeles
          </Button>
          <Button variant="ghost" className="text-muted-foreground" onClick={closeIntro}>
            Skip
          </Button>
        </div>
      )}
      <Button
        variant="ghost"
        size="icon"
        aria-label={text.publish}
        className={intro ? "relative z-[95] rounded-full bg-primary text-primary-foreground ring-4 ring-primary/40 animate-pulse" : undefined}
        onClick={() => {
          setIntro(false);
          setChoice(true);
        }}
      >
        <Plus size={29} />
      </Button>
      <input
        ref={input}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const v = socialUpload.safeParse({ kind, mime: socialFileMime(f), bytes: f.size });
          if (!v.success) {
            toast.error("JPEG, PNG, WebP, GIF, MP4, WebM, MOV · max. 500 MB");
            return;
          }
          setFile(f);
          setDraft(null);
          setUploaded(false);
        }}
      />
      {choice && (
        <div className="social-dialog-shade">
          <section
            role="dialog"
            aria-modal="true"
            aria-label={text.publish}
            className="social-choice"
          >
            <Button
              variant="ghost"
              size="icon"
              className="self-end"
              aria-label={text.close}
              onClick={() => setChoice(false)}
            >
              <X />
            </Button>
            <Button variant="outline" onClick={() => choose("story")}>
              <Image />
              {text.story}
            </Button>
            <Button variant="outline" onClick={() => choose("post")}>
              <Film />
              {text.post}
            </Button>
          </section>
        </div>
      )}
      {file && (
        <div className="social-dialog-shade">
          <section
            role="dialog"
            aria-modal="true"
            aria-label={kind === "story" ? text.story : text.post}
            className="social-compose"
          >
            <header className="flex items-center justify-between">
              <h2>{kind === "story" ? text.story : text.post}</h2>
              <Button
                variant="ghost"
                size="icon"
                disabled={busy}
                aria-label={text.close}
                onClick={() => {
                  setFile(null);
                  setDraft(null);
                  setUploaded(false);
                }}
              >
                <X />
              </Button>
            </header>
            {preview &&
              (socialFileMime(file).startsWith("video/") ? (
                <video src={preview} controls playsInline className="social-preview" />
              ) : (
                <img src={preview} alt="" className="social-preview" />
              ))}
            {kind === "post" && (
              <textarea
                aria-label={text.description}
                placeholder={text.description}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={2200}
                className="min-h-20 resize-none rounded border border-border bg-background p-3"
              />
            )}
            <Button disabled={busy} onClick={submit}>
              {busy ? "…" : text.publish}
            </Button>
          </section>
        </div>
      )}
    </>
  );
}
export function SocialFeed() {
  const text = useWords();
  const { userId } = useAuth();
  const go = useNavigate();
  const notifications = useNotifications();
  const [likedOnly, setLikedOnly] = useState(false);
  const liked = useQuery({
    queryKey: ["social", "liked", userId],
    enabled: !!userId && likedOnly,
    queryFn: () => readLikedSocial(),
  });
  const q = useInfiniteQuery({
    queryKey: ["social", "feed", userId],
    enabled: !!userId,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => readSocial({ data: { kind: "post", before: pageParam } }),
    getNextPageParam: (last) =>
      last.length === 20 ? last[last.length - 1]?.publishedAt : undefined,
    refetchInterval: 60000,
  });
  const stories = useQuery({
    queryKey: ["social", "stories", userId],
    enabled: !!userId,
    queryFn: () => readSocial({ data: { kind: "story" } }),
    refetchInterval: 60000,
  });
  const groups = [
    ...new Map([...(stories.data ?? [])].reverse().map((i) => [i.author.id, i])).values(),
  ];
  return (
    <>
      <header className="social-feed-header">
        <SocialComposer />
        <h1 className="font-display text-xl">{text.forYou}</h1>
        <div className="flex items-center">
          <Button
            variant="ghost"
            size="icon"
            aria-label={text.liked}
            aria-pressed={likedOnly}
            className={likedOnly ? "text-destructive" : ""}
            onClick={() => setLikedOnly((v) => !v)}
          >
            <Heart fill={likedOnly ? "currentColor" : "none"} />
          </Button>
          <Link to="/notificari" className="relative p-2" aria-label={text.notifications}>
            <Bell />
            {notifications.unread > 0 && (
              <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-destructive" />
            )}
          </Link>
          <Button variant="ghost" size="icon" asChild><Link to="/muzica" aria-label="YouTube Music"><Music2 /></Link></Button>
        </div>
      </header>
      <div className="social-story-strip">
        {groups.map((i) => (
          <Button
            key={i.author.id}
            variant="ghost"
            className="h-auto w-20 shrink-0 flex-col gap-2 p-0"
            onClick={() => go({ to: "/stiri/story/$id", params: { id: i.id } })}
          >
            <span className="social-story-ring">
              <StoredAvatar
                bucket="avatars"
                path={i.author.avatar}
                fallback={i.author.nickname ?? "EX"}
                className="h-14 w-14 rounded-full"
              />
            </span>
            <span className="max-w-full truncate text-xs">
              {i.author.id === userId ? text.own : i.author.nickname}
            </span>
          </Button>
        ))}
        {stories.isError && <ReadFailure onRetry={() => stories.refetch()}/>}
        {!groups.length && !stories.isError && (
          <p className="py-3 text-sm text-muted-foreground">
            {stories.isPending ? "…" : text.noStories}
          </p>
        )}
      </div>
      <UploadProgressRow />
      <main className="social-post-list">
        {q.isError && (
          <Button variant="outline" onClick={() => q.refetch()}>
            {text.error} ↻
          </Button>
        )}
        {likedOnly && <h2 className="px-4 py-3 text-lg text-destructive">{text.liked}</h2>}
        {likedOnly && liked.isError && <ReadFailure onRetry={() => liked.refetch()}/>}
        {(likedOnly ? liked.isPending : q.isPending) ? (
          <p className="p-6 text-center">…</p>
        ) : !(likedOnly ? liked.data : q.data?.pages.flat())?.length ? (
          <div className="py-16 text-center">
            <Image className="mx-auto mb-4 h-12 w-12 text-secondary" />
            <h2>{(likedOnly ? liked.isError : q.isError) ? text.unavailable : likedOnly ? text.noLiked : text.empty}</h2>
          </div>
        ) : (
          (likedOnly ? (liked.data ?? []) : (q.data?.pages.flat() ?? [])).map((item) => (
            <article key={item.id} className="border-b border-border pb-4">
              {!!item.repostedBy?.length && (
                <p className="px-4 py-2 text-xs text-secondary">
                  <Repeat2 className="mr-2 inline h-3 w-3" />
                  {item.repostedBy.map((a) => a.nickname).join(", ")}
                </p>
              )}
              <div className="flex items-center px-3">
                <SocialAuthorRow author={item.author} />
                <SocialMenu item={item} />
              </div>
              <SocialMedia
                item={item}
                onOpen={() => go({ to: "/stiri/postare/$id", params: { id: item.id } })}
              />
              <SocialActions item={item} />
              {item.description && (
                <p className="whitespace-pre-wrap break-words px-4 text-sm">
                  <strong className="mr-2 text-gold">{item.author.nickname}</strong>
                  {item.description}
                </p>
              )}
              <p className="mt-2 flex items-center justify-between gap-3 px-4 text-xs text-muted-foreground">
                <span>{new Date(item.publishedAt).toLocaleString()}</span>
                <ViewCount id={item.id} />
              </p>
            </article>
          ))
        )}
        {!likedOnly && q.hasNextPage && (
          <Button
            variant="outline"
            className="m-4"
            disabled={q.isFetchingNextPage}
            onClick={() => q.fetchNextPage()}
          >
            {text.next}
          </Button>
        )}
      </main>
    </>
  );
}
export function SocialFullPost({ id }: { id: string }) {
  const { userId } = useAuth();
  const text = useWords();
  const go = useNavigate();
  const q = useQuery({
    queryKey: ["social", "item", id, userId],
    enabled: !!userId,
    queryFn: () => readSocial({ data: { kind: "post", id } }),
  });
  const feed = useInfiniteQuery({
    queryKey: ["social", "full-feed", userId],
    enabled: !!userId,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => readSocial({ data: { kind: "post", before: pageParam } }),
    getNextPageParam: (last) =>
      last.length === 20 ? last[last.length - 1]?.publishedAt : undefined,
  });
  const items =
    q.data?.[0]?.kind === "post"
      ? [q.data[0], ...(feed.data?.pages.flat() ?? []).filter((i) => i.id !== id)]
      : [];
  return (
    <div className="social-fullscreen">
      <div className="social-full-top">
        <SocialComposer />
        <span>EX GAMING</span>
        <Button
          variant="ghost"
          size="icon"
          aria-label={text.close}
          onClick={() => go({ to: "/stiri" })}
        >
          <X />
        </Button>
      </div>
      <div className="social-reels">
        {q.isPending ? (
          <p className="m-auto">…</p>
        ) : !items.length ? (
          q.isError || feed.isError ? <ReadFailure onRetry={() => Promise.all([q.refetch(), feed.refetch()])}/> : <p className="m-auto">{text.unavailable}</p>
        ) : (
          items.map((item) => (
            <article key={item.id} className="social-reel">
              <DoubleTapLike item={item}>
                <SocialMedia item={item} open />
              </DoubleTapLike>
              <div className="social-reel-actions">
                <SocialActions item={item} vertical />
              </div>
              <div className="social-reel-author">
                <div className="flex items-center gap-1">
                  <div className="min-w-0 flex-1">
                    <SocialAuthorRow author={item.author} />
                  </div>
                  <SocialMenu item={item} />
                </div>
                {item.description && (
                  <p className="line-clamp-3 whitespace-pre-wrap break-words px-3 text-sm">
                    {item.description}
                  </p>
                )}
              </div>
            </article>
          ))
        )}
        {feed.hasNextPage && (
          <Button
            variant="outline"
            className="m-4"
            disabled={feed.isFetchingNextPage}
            onClick={() => feed.fetchNextPage()}
          >
            {text.next}
          </Button>
        )}
      </div>
    </div>
  );
}
export function SocialStory({ id }: { id: string }) {
  const { userId } = useAuth();
  const text = useWords();
  const go = useNavigate();
  const q = useQuery({
    queryKey: ["social", "story-item", id, userId],
    enabled: !!userId,
    queryFn: () => readSocial({ data: { kind: "story", id } }),
  });
  const stories = useQuery({
    queryKey: ["social", "stories", userId],
    enabled: !!userId,
    queryFn: () => readSocial({ data: { kind: "story" } }),
  });
  const [index, setIndex] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const act = useServerFn(actSocial);
  const qcStory = useQueryClient();
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [likedNow, setLikedNow] = useState<Record<string, boolean>>({});
  const start = q.data?.[0]?.kind === "story" ? q.data[0] : undefined;
  const items = start
    ? [
        start,
        ...(stories.data ?? []).filter((s) => s.id !== id && s.author.id === start.author.id),
        ...(stories.data ?? []).filter((s) => s.author.id !== start.author.id),
      ]
    : [];
  const item = items[index];
  const isVideo = !!item?.mime.startsWith("video/");
  const duration = isVideo ? 1000 : 7000;
  function next() {
    if (index + 1 < items.length) setIndex(index + 1);
    else go({ to: "/stiri" });
  }
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);
  function nextAuthor() {
    const a = items[index]?.author.id;
    const n = items.findIndex((s, i) => i > index && s.author.id !== a);
    if (n >= 0) setIndex(n); else go({ to: "/stiri" });
  }
  function prevAuthor() {
    const a = items[index]?.author.id;
    let i = index;
    while (i > 0 && items[i]?.author.id === a) i--;
    if (items[i]?.author.id === a) { setIndex(i); setElapsed(0); return; }
    const pa = items[i]?.author.id;
    while (i > 0 && items[i - 1]?.author.id === pa) i--;
    setIndex(i);
  }
  function prevStory() {
    if (index > 0) setIndex(index - 1);
    else { setElapsed(0); setRestart((r) => r + 1); }
  }
  const [restart, setRestart] = useState(0);
  function onStoryRelease(e: React.PointerEvent) {
    const t = touch.current; touch.current = null;
    setPaused(false);
    if (!t) return;
    const dx = e.clientX - t.x, dy = e.clientY - t.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { dx < 0 ? nextAuthor() : prevAuthor(); return; }
    if (Date.now() - t.t > 250 || Math.abs(dx) > 10 || Math.abs(dy) > 10) return; // hold = pause only
    const rect = e.currentTarget.getBoundingClientRect();
    if (e.clientX - rect.left < rect.width / 3) prevStory(); else next();
  }
  useEffect(() => {
    setElapsed(0);
    setPaused(false);
    touch.current = null;
  }, [item?.id]);
  useEffect(() => {
    if (!item || paused || isVideo) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      setElapsed((v) => v + 100);
    }, 100);
    return () => clearInterval(timer);
  }, [item?.id, paused]);
  useEffect(() => {
    if (!isVideo && elapsed >= duration) next();
  }, [elapsed, duration]);
  const mineStory = item?.author.id === userId;
  const [viewersOpen, setViewersOpen] = useState(false);
  const viewerProfile = useFfProfile();
  useEffect(() => {
    if (item && userId && item.author.id !== userId) void supabase.rpc("social_mark_story_view", { _id: item.id });
  }, [item?.id, userId]);
  const viewers = useQuery({
    queryKey: ["social", "story-viewers", item?.id],
    enabled: !!item && mineStory,
    refetchInterval: 15000,
    queryFn: async () => {
      if (!item) return [];
      const { data, error } = await supabase.rpc("social_story_viewers", { _id: item.id });
      if (error) throw error;
      return data ?? [];
    },
  });
  const isLiked = item ? (likedNow[item.id] ?? item.liked) : false;
  async function likeStory() {
    if (!item) return;
    setLikedNow((v) => ({ ...v, [item.id]: !isLiked }));
    try {
      await act({ data: { id: item.id, action: "like" } });
    } catch {
      setLikedNow((v) => ({ ...v, [item.id]: isLiked }));
      toast.error(text.error);
    }
  }
  async function sendReply() {
    if (!item || !reply.trim() || sending) return;
    setSending(true);
    const { error } = await supabase.rpc("dm_send", {
      _to: item.author.id,
      _body: `↩ A răspuns la story-ul tău: ${reply.trim()}`.slice(0, 2000),
    });
    setSending(false);
    if (error) {
      toast.error("Nu poți scrie acestui jucător încă — urmărește-l mai întâi.");
      return;
    }
    setReply("");
    setPaused(false);
    void qcStory.invalidateQueries({ queryKey: ["dm-inbox"] });
    toast.success("Răspuns trimis în Mesaje");
  }
  return (
    <div className="social-fullscreen social-story social-story-ig">
      <div className="social-story-progress">
        {items.map((i, n) => (
          <progress
            key={i.id}
            value={n < index ? 100 : n === index ? (elapsed / duration) * 100 : 0}
            max={100}
          />
        ))}
      </div>
      <header className="social-story-header">
        {item && (
          <>
            <SocialAuthorRow author={item.author} />
            <SocialMenu item={item} />
          </>
        )}
        <Button
          variant="ghost"
          size="icon"
          aria-label={text.close}
          onClick={() => go({ to: "/stiri" })}
        >
          <X />
        </Button>
      </header>
      <div
        className="social-story-body"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); touch.current = { x: e.clientX, y: e.clientY, t: Date.now() }; setPaused(true); }}
        onPointerUp={(e) => onStoryRelease(e)}
        onPointerCancel={() => { touch.current = null; setPaused(false); }}
        onLostPointerCapture={() => { if (touch.current) { touch.current = null; setPaused(false); } }}
        style={{ touchAction: "none" }}
      >
        {item ? (
          <SocialMedia key={`${item.id}-${restart}`} item={item} open onEnded={next} paused={paused} onProgress={isVideo ? (f) => setElapsed(f * 1000) : undefined} />
        ) : (
          q.isError || stories.isError ? <ReadFailure onRetry={() => Promise.all([q.refetch(), stories.refetch()])}/> : <p>{q.isPending ? "…" : text.unavailable}</p>
        )}
      </div>
      {item && mineStory && (
        <button
          className="social-story-reply social-story-activity"
          onClick={() => { setPaused(true); setViewersOpen(true); }}
        >
          <span className="flex -space-x-2">
            {(viewers.data ?? []).slice(0, 3).map((v) => (
              <StoredAvatar key={v.user_id} bucket="avatars" path={v.avatar} fallback={(v.nickname ?? "EX").slice(0, 2)} className="h-8 w-8 rounded-full border-2 border-background" />
            ))}
          </span>
          <span className="text-sm font-semibold">
            Activitate{viewers.data?.length ? ` · ${viewers.data.length}` : ""}
          </span>
        </button>
      )}
      {item && mineStory && (
        <ShareButton kind="story" id={item.id} size="lg" className="fixed bottom-3 right-3 z-20 h-12 w-12 mb-[env(safe-area-inset-bottom)]" onOpenChange={(o) => setPaused(o)} />
      )}
      {viewersOpen && (
        <div className="social-viewers">
          <header>
            <b>Cine a văzut · {viewers.data?.length ?? 0}</b>
            <Button variant="ghost" size="icon" aria-label={text.close} onClick={() => { setViewersOpen(false); setPaused(false); }}>
              <X />
            </Button>
          </header>
          <main>
            {!viewers.data?.length && <p className="mt-10 text-center text-sm text-muted-foreground">Nimeni încă</p>}
            {viewers.data?.map((v) => (
              <button key={v.user_id} className="social-viewer-row" onClick={() => viewerProfile.open({ userId: v.user_id, nickname: v.nickname })}>
                <StoredAvatar bucket="avatars" path={v.avatar} fallback={(v.nickname ?? "EX").slice(0, 2)} className="h-12 w-12 shrink-0 rounded-md" />
                <span className="min-w-0 flex-1 text-left">
                  <b className="block truncate text-gold">{v.nickname ?? "EX"}</b>
                  <span className="text-xs text-muted-foreground">Nv.{v.level ?? "—"}</span>
                </span>
                {v.liked && <Heart className="text-destructive" fill="currentColor" size={22} aria-label="A apreciat" />}
              </button>
            ))}
          </main>
          {viewerProfile.node}
        </div>
      )}
      {item && !mineStory && (
        <footer className="social-story-reply">
          <input
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            onFocus={() => setPaused(true)}
            onBlur={() => !reply && setPaused(false)}
            onKeyDown={(e) => e.key === "Enter" && void sendReply()}
            placeholder="Trimite un mesaj..."
            maxLength={500}
            enterKeyHint="send"
          />
          {reply.trim() ? (
            <Button variant="ghost" size="icon" aria-label="Trimite răspuns" disabled={sending} onClick={() => void sendReply()}>
              <Send />
            </Button>
          ) : (
            <>
              <Button variant="ghost" size="icon" aria-label="Apreciază" aria-pressed={isLiked} className={isLiked ? "text-destructive" : ""} onClick={() => void likeStory()}>
                <Heart fill={isLiked ? "currentColor" : "none"} />
              </Button>
              <ShareButton kind="story" id={item.id} size="lg" onOpenChange={(o) => setPaused(o)} />
            </>
          )}
        </footer>
      )}
    </div>
  );
}
export function SocialComments({ id, onClose }: { id: string; onClose?: () => void }) {
  const { userId, profile: me } = useAuth();
  const text = useWords();
  const go = useNavigate();
  const qc = useQueryClient();
  const act = useServerFn(actSocial);
  const remove = useServerFn(deleteSocialComment);
  const edit = useServerFn(editSocial);
  const likeC = useServerFn(likeSocialComment);
  const [editing, setEditing] = useState<string | null>(null);
  const [menu, setMenu] = useState<SocialComment | null>(null);
  const lastTap = useRef<{ id: string; t: number } | null>(null);
  async function toggleLike(cid: string) {
    try {
      await likeC({ data: { id: cid } });
      await qc.invalidateQueries({ queryKey: ["social", "comments", id] });
    } catch {
      toast.error(text.error);
    }
  }
  function tap(cid: string) {
    const now = Date.now();
    if (lastTap.current?.id === cid && now - lastTap.current.t < 350) {
      lastTap.current = null;
      toggleLike(cid);
    } else lastTap.current = { id: cid, t: now };
  }
  const profile = useFfProfile();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [guide, setGuide] = useState(false);
  const [remember, setRemember] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    setGuide(localStorage.getItem("exg-swipe-guide-off") !== "1");
  }, []);
  function closeGuide() {
    if (remember) localStorage.setItem("exg-swipe-guide-off", "1");
    setGuide(false);
  }
  function replyTo(nick: string | null) {
    setBody((b) => `@${nick ?? "EX"} ${b.replace(/^@\S+\s/, "")}`.slice(0, 1000));
    inputRef.current?.focus();
  }
  const q = useInfiniteQuery({
    queryKey: ["social", "comments", id, userId],
    enabled: !!userId,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => readSocialComments({ data: { id, before: pageParam } }),
    getNextPageParam: (last) => (last.length === 50 ? last[last.length - 1]?.createdAt : undefined),
  });
  async function send() {
    if (!body.trim() || busy) return;
    setBusy(true);
    try {
      if (editing) await edit({ data: { target: "comment", id: editing, body } });
      else await act({ data: { id, action: "comment", body } });
      setBody("");
      setEditing(null);
      await qc.invalidateQueries({ queryKey: ["social"] });
    } catch {
      toast.error(text.error);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="social-fullscreen social-comments z-[100]" onClick={(event) => event.stopPropagation()}>
      <header className="flex shrink-0 items-center justify-between border-b border-border px-4 py-3">
        <h1 className="text-xl">{text.comments}</h1>
        <Button
          variant="ghost"
          size="icon"
          aria-label={text.close}
          onClick={() => onClose ? onClose() : go({ to: "/stiri/postare/$id", params: { id } })}
        >
          <X />
        </Button>
      </header>
      <main className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
        {q.isError ? (
          <ReadFailure onRetry={() => q.refetch()}/>
        ) : q.isPending ? (
          <p>…</p>
        ) : (
          q.data?.pages.flat().map((c, idx) => (
            <SwipeReply
              key={c.id}
              hint={guide && idx === 0}
              label={text.reply}
              onReply={() => replyTo(c.author.nickname)}
            >
              <Button
                variant="ghost"
                className="h-auto shrink-0 p-0"
                aria-label={c.author.nickname ?? "Profil"}
                onClick={() => profile.open({ userId: c.author.id, nickname: c.author.nickname })}
              >
                <StoredAvatar
                  bucket="avatars"
                  path={c.author.avatar}
                  fallback={c.author.nickname ?? "EX"}
                  className="h-10 w-10"
                />
              </Button>
              <div className="min-w-0 flex-1">
                <p className="text-sm">
                  <button
                    type="button"
                    className="font-bold text-gold"
                    onClick={() => profile.open({ userId: c.author.id, nickname: c.author.nickname })}
                  >
                    {c.author.nickname}
                  </button>
                  <span className="ml-2 text-xs text-muted-foreground">
                    {new Date(c.createdAt).toLocaleString()}
                  </span>
                </p>
                <p
                  className="select-none whitespace-pre-wrap break-words text-sm"
                  onClick={() => tap(c.id)}
                >
                  {c.body}
                  {c.edited && (
                    <span className="ml-1 text-xs text-muted-foreground">({text.edited})</span>
                  )}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-center">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label={text.more}
                  onClick={() => setMenu(c)}
                >
                  <MoreVertical size={18} />
                </Button>
                <button
                  type="button"
                  aria-label={text.like}
                  aria-pressed={!!c.liked}
                  className={`flex flex-col items-center text-xs ${c.liked ? "text-destructive" : "text-muted-foreground"}`}
                  onClick={() => toggleLike(c.id)}
                >
                  <Heart size={16} fill={c.liked ? "currentColor" : "none"} />
                  {!!c.likes && <span>{c.likes}</span>}
                </button>
              </div>
            </SwipeReply>
          ))
        )}
        {q.hasNextPage && (
          <Button
            variant="outline"
            disabled={q.isFetchingNextPage}
            onClick={() => q.fetchNextPage()}
          >
            {text.more}
          </Button>
        )}
      </main>
      <footer className="social-comment-footer">
        <div className="flex gap-3 pb-3">
          {["❤️", "🙌", "🔥", "👏", "😂", "😍"].map((e) => (
            <Button
              key={e}
              size="icon"
              variant="ghost"
              onClick={() => setBody((b) => (b + e).slice(0, 1000))}
            >
              {e}
            </Button>
          ))}
        </div>
        {editing && (
          <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
            <span>
              <Pencil size={12} className="mr-1 inline" />
              {text.edit}
            </span>
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setBody("");
              }}
            >
              {text.cancel}
            </button>
          </div>
        )}
        <form
          className="flex items-center gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <StoredAvatar
            bucket="avatars"
            path={me?.avatar_url ?? null}
            fallback={me?.ff_nickname ?? "EX"}
            className="h-12 w-12 shrink-0 rounded-lg"
          />
          <div className="flex min-w-0 flex-1 items-center rounded-full border border-border bg-muted/60 pl-5 pr-1.5">
            <textarea
              ref={inputRef}
              rows={1}
              aria-label={text.comment}
              placeholder={text.comment}
              value={body}
              maxLength={1000}
              onChange={(e) => setBody(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              className="max-h-28 min-w-0 flex-1 resize-none bg-transparent py-3.5 text-base outline-none placeholder:text-muted-foreground"
            />
            {body.trim() && (
              <Button
                type="submit"
                size="icon"
                variant="ghost"
                className="h-10 w-10 shrink-0 rounded-full text-primary"
                disabled={busy}
                aria-label={text.comments}
              >
                <Send size={20} />
              </Button>
            )}
          </div>
        </form>
      </footer>
      {menu && (
        <div className="social-dialog-shade" onClick={() => setMenu(null)}>
          <section
            role="dialog"
            aria-modal="true"
            aria-label={text.more}
            className="social-choice"
            onClick={(e) => e.stopPropagation()}
          >
            <Button
              variant="outline"
              onClick={() => {
                toggleLike(menu.id);
                setMenu(null);
              }}
            >
              <Heart fill={menu.liked ? "currentColor" : "none"} />
              {text.like}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setEditing(null);
                replyTo(menu.author.nickname);
                setMenu(null);
              }}
            >
              <MessageCircle />
              {text.reply}
            </Button>
            {menu.author.id === userId && (
              <>
                <Button
                  variant="outline"
                  onClick={() => {
                    setEditing(menu.id);
                    setBody(menu.body);
                    setMenu(null);
                    inputRef.current?.focus();
                  }}
                >
                  <Pencil />
                  {text.edit}
                </Button>
                <Button
                  variant="destructive"
                  onClick={async () => {
                    const cid = menu.id;
                    setMenu(null);
                    try {
                      await remove({ data: { id: cid } });
                      await qc.invalidateQueries({ queryKey: ["social"] });
                    } catch {
                      toast.error(text.error);
                    }
                  }}
                >
                  <Trash2 />
                  {text.remove}
                </Button>
              </>
            )}
            <Button variant="ghost" onClick={() => setMenu(null)}>
              {text.cancel}
            </Button>
          </section>
        </div>
      )}
      {guide && !!q.data?.pages.flat().length && (
        <div className="social-swipe-guide" role="dialog" aria-modal="true">
          <div className="social-swipe-guide-card">
            <div className="social-swipe-hand" aria-hidden>👉</div>
            <p className="text-center text-lg font-bold">{text.swipeGuide}</p>
            <label className="flex items-center justify-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="h-5 w-5 accent-primary"
              />
              {text.dontRemind}
            </label>
            <Button className="w-full" onClick={closeGuide}>
              {text.ok}
            </Button>
          </div>
        </div>
      )}
      {profile.node}
    </div>
  );
}

function SwipeReply({
  children,
  hint,
  label,
  onReply,
}: {
  children: React.ReactNode;
  hint: boolean;
  label: string;
  onReply: () => void;
}) {
  const [dx, setDx] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  return (
    <div className="relative overflow-hidden">
      <span
        className="absolute left-2 top-1/2 -translate-y-1/2 text-xs font-bold text-primary"
        style={{ opacity: Math.min(1, dx / 60) }}
        aria-hidden
      >
        ↩ {label}
      </span>
      <article
        className={`flex items-start gap-3 bg-background ${hint ? "social-swipe-nudge" : ""}`}
        style={{ transform: `translateX(${dx}px)`, transition: start.current ? "none" : "transform .25s" }}
        onTouchStart={(e) => {
          const t = e.touches[0];
          if (t) start.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchMove={(e) => {
          const t = e.touches[0];
          if (!start.current || !t) return;
          const x = t.clientX - start.current.x;
          if (Math.abs(t.clientY - start.current.y) > Math.abs(x)) return;
          setDx(Math.max(0, Math.min(90, x)));
        }}
        onTouchEnd={() => {
          if (dx > 60) onReply();
          start.current = null;
          setDx(0);
        }}
      >
        {children}
      </article>
    </div>
  );
}

function ViewCount({ id }: { id: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["social", "views", id],
    staleTime: 30000,
    queryFn: async () => { const { data, error } = await supabase.rpc('social_view_count', { _id: id }); if (error) throw error; return Number(data ?? 0); },
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (e?.isIntersecting) {
        io.disconnect();
        void supabase.rpc("social_mark_view", { _id: id }).then(() => qc.invalidateQueries({ queryKey: ["social", "views", id] }));
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, [id]);
  const n = q.data ?? 0;
  return (
    <span ref={ref} className="flex shrink-0 items-center gap-1">
      <Eye size={14} />
      {q.isError && q.data === undefined ? '—' : n.toLocaleString("ro-RO")} {n === 1 ? "vizualizare" : "vizualizări"}
    </span>
  );
}
