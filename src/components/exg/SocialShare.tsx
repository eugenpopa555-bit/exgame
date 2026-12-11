import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Search, X, Play, CircleDashed } from "lucide-react";
import { readSocial } from "@/lib/social.functions";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { StoredAvatar } from "./Img";
import { siTelegram, siWhatsapp, siFacebook, siVk, siX, siInstagram, siTiktok } from "simple-icons";
import { captureRepostPreview } from "@/lib/social-repost";
import { socialShareData, socialShareUrl } from "@/lib/social-share";

export type ShareKind = "story" | "postare";
const SHARE_RE = /https:\/\/exgame\.app\/stiri\/(story|postare)\/([0-9a-f-]{36})/i;

export function shareBody(kind: ShareKind, id: string) {
  return `${kind === "story" ? "📤 Story distribuit" : "📤 Postare distribuită"}\nhttps://exgame.app/stiri/${kind}/${id}`;
}

/** Signed address of a post's media, valid for an hour; null while loading or when the post is not readable. */
function useSocialMediaUrl(path: string | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setUrl(null);
    if (!path) return;
    supabase.storage.from("social-media").createSignedUrl(path, 3600)
      .then(({ data }) => { if (live) setUrl(data?.signedUrl ?? null); })
      .catch(() => {});
    return () => { live = false; };
  }, [path]);
  return url;
}

/** Tall preview of a shared post or story: author on top, play mark in the middle. */
export function SharedPostTile({ url, video, author, avatar, story }: { url: string | null; video: boolean; author: string; avatar?: React.ReactNode; story: boolean }) {
  return (
    <span className="chat-share-tile">
      {url && (video
        ? <video src={`${url}#t=0.1`} muted playsInline preload="metadata" tabIndex={-1} />
        : <img src={url} alt="" loading="lazy" draggable={false} />)}
      <span className="chat-share-author"><span className="chat-share-avatar">{avatar}</span><b>{author}</b></span>
      {video && <Play className="chat-share-play" fill="currentColor" aria-hidden="true" />}
      <span className="chat-share-kind" aria-hidden="true">{story ? <CircleDashed size={20} /> : <svg viewBox="0 0 24 24" width="22" height="22"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5" fill="currentColor" /><path d="M10 8.2v7.6l6-3.8Z" fill="var(--background)" /></svg>}</span>
    </span>
  );
}

/** Tappable card for shared stories/posts inside chats; returns null for plain text. */
export function SharedSocialCard({ body }: { body: string }) {
  const m = body.match(SHARE_RE);
  const kind = (m?.[1] ?? "").toLowerCase() as ShareKind;
  const id = m?.[2] ?? "";
  const { userId } = useAuth();
  const q = useQuery({
    queryKey: kind === "story" ? ["social", "shared-story", id, userId] : ["social", "item", id, userId],
    enabled: !!m && !!userId,
    retry: false,
    staleTime: 5 * 60_000,
    queryFn: () => readSocial({ data: { kind: kind === "story" ? "story" : "post", id } }),
  });
  const item = q.data?.[0];
  const url = useSocialMediaUrl(item?.path);
  if (!m) return null;
  const label = kind === "story" ? "Story distribuit" : "Postare distribuită";
  const to = kind === "story" ? "/stiri/story/$id" : "/stiri/postare/$id";
  if (item) return (
    <Link to={to} params={{ id }} aria-label={`${label} · ${item.author.nickname ?? "EX"}`} draggable={false} className="block">
      <SharedPostTile url={url} video={item.mime.startsWith("video/")} story={kind === "story"} author={item.author.nickname ?? "EX"}
        avatar={<StoredAvatar bucket="avatars" path={item.author.avatar} fallback={(item.author.nickname ?? "EX").slice(0, 2)} className="h-7 w-7 !rounded-full" />} />
    </Link>
  );
  return (
    <Link to={to} params={{ id }} draggable={false} className="chat-pill flex items-center gap-3 text-sm font-semibold">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-background/20"><Play size={18} /></span>
      <span>{label}<br /><span className="text-xs font-normal opacity-70">{q.isPending ? "…" : q.isError || !item ? (kind === "story" ? "Story-ul nu mai este disponibil" : "Apasă pentru a deschide") : ""}</span></span>
    </Link>
  );
}

type Target = { key: string; kind: "user" | "clan"; id: string; name: string; avatar: string | null };

export function PlaneIcon({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" style={{ width: size, height: size }} aria-hidden>
      <path d="M3.6 6.6C2.8 5 3.6 4.4 5 4.4h14.2c1.5 0 2.2.8 1.4 2.1l-7.4 12.3c-.8 1.3-1.9 1.2-2.4-.2L8.9 12.6Z" />
      <path d="M8.9 12.6 14.6 8.6" />
    </svg>
  );
}

export function ShareButton({ kind, id, onOpenChange, className, size }: { kind: ShareKind; id: string; onOpenChange?: (open: boolean) => void; className?: string; size?: "lg" }) {
  const [open, setOpen] = useState(false);
  const set = (v: boolean) => { setOpen(v); onOpenChange?.(v); };
  return (
    <>
      <Button variant="ghost" size={size === "lg" ? "icon" : undefined} aria-label="Trimite" className={className} onClick={(e) => { e.stopPropagation(); set(true); }}>
        <PlaneIcon size={size === "lg" ? 30 : 26} />
      </Button>
      {open && createPortal(<ShareSheet kind={kind} id={id} onClose={() => set(false)} />, document.body)}
    </>
  );
}

function ShareSheet({ kind, id, onClose }: { kind: ShareKind; id: string; onClose: () => void }) {
  const { userId, membership } = useAuth();
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string>();
  const [capturing, setCapturing] = useState(true);
  useEffect(() => {
    let active = true;
    void captureRepostPreview(id).then((image) => { if (active) setPreview(image); })
      .catch(() => {}).finally(() => { if (active) setCapturing(false); });
    return () => { active = false; };
  }, [id]);
  const targets = useQuery({
    queryKey: ["share-targets", userId, membership?.clan_id],
    enabled: !!userId,
    queryFn: async (): Promise<Target[]> => {
      const out: Target[] = [];
      const clan = membership?.status === "active" ? membership.clan : null;
      if (clan) out.push({ key: `c:${clan.id}`, kind: "clan", id: clan.id, name: clan.name ?? "Clan", avatar: clan.logo_url });
      const { data: follows } = await supabase.from("player_follows").select("followed_id").eq("follower_id", userId!).order("created_at", { ascending: false }).limit(90);
      const peers = await Promise.all((follows ?? []).map(async (f) => (await supabase.rpc("dm_peer", { _peer: f.followed_id })).data?.[0]));
      for (const p of peers) if (p?.allowed) out.push({ key: `u:${p.id}`, kind: "user", id: p.id, name: p.nickname ?? "EX", avatar: p.avatar });
      return out;
    },
  });
  const list = (targets.data ?? []).filter((t) => t.name.toLowerCase().includes(q.trim().toLowerCase()));
  function toggle(k: string) {
    setPicked((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });
  }
  async function send() {
    if (!picked.size || busy) return;
    setBusy(true);
    const body = shareBody(kind, id);
    let failed = 0;
    for (const t of (targets.data ?? []).filter((t) => picked.has(t.key))) {
      const { error } = t.kind === "clan"
        ? await supabase.from("messages").insert({ clan_id: t.id, user_id: userId!, body })
        : await supabase.rpc("dm_send", { _to: t.id, _body: body });
      if (error) failed++;
    }
    setBusy(false);
    void qc.invalidateQueries({ queryKey: ["dm-inbox"] });
    if (failed) toast.error(`Nu s-a putut trimite la ${failed}`);
    else toast.success("Trimis!");
    onClose();
  }
  return (
    <div className="fixed inset-0 z-[120] flex flex-col bg-background" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
      <header className="flex items-center gap-2 p-3">
        <label className="flex flex-1 items-center gap-2 rounded-full bg-muted px-4 py-2">
          <Search size={18} className="text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Caută" className="w-full bg-transparent outline-none" />
        </label>
        <Button variant="ghost" size="icon" aria-label="Închide" onClick={onClose}><X /></Button>
      </header>
      <main className="flex-1 overflow-y-auto px-3 pb-56">
        {preview && <div className="mb-4 flex items-center gap-3 border-b border-border pb-3">
          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-md bg-muted">
            <img src={preview} alt="Poza postării distribuite" className="h-full w-full object-cover" />
            <Play size={20} className="absolute bottom-1 right-1 text-primary-foreground drop-shadow" />
          </div>
          <span className="min-w-0 break-words text-sm text-muted-foreground">{kind === "story" ? "Story" : "Postare"} · EX GAMING</span>
        </div>}
        {targets.isPending && <p className="mt-10 text-center text-muted-foreground">…</p>}
        {!targets.isPending && !list.length && <p className="mt-10 text-center text-sm text-muted-foreground">Nu urmărești pe nimeni încă</p>}
        <div className="grid grid-cols-3 gap-x-3 gap-y-5">
          {list.map((t) => {
            const on = picked.has(t.key);
            return (
              <button key={t.key} onClick={() => toggle(t.key)} className="flex min-w-0 flex-col items-center gap-1.5">
                <span className={`relative block aspect-square w-full overflow-hidden rounded-xl border-2 ${on ? "border-primary" : "border-transparent"}`}>
                  <StoredAvatar bucket={t.kind === "clan" ? "clan-logos" : "avatars"} path={t.avatar} fallback={t.name.slice(0, 2)} className="h-full w-full rounded-lg" />
                  {on && <span className="absolute bottom-1 right-1 grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground"><Check size={14} /></span>}
                </span>
                <span className="w-full truncate text-center text-sm">{t.kind === "clan" ? `🛡 ${t.name}` : t.name}</span>
              </button>
            );
          })}
        </div>
      </main>
      <footer className="absolute inset-x-0 bottom-0 border-t border-border bg-background/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {picked.size > 0 && (
          <Button className="mb-3 w-full" size="lg" disabled={busy} onClick={() => void send()}>
            {busy ? "…" : `Trimite (${picked.size})`}
          </Button>
        )}
        <ExternalShareBar kind={kind} id={id} preview={preview} capturing={capturing} />
      </footer>
    </div>
  );
}

const EXTERNAL: { key: string; label: string; bg: string; icon?: { path: string }; url?: (u: string, t: string) => string }[] = [
  { key: "telegram", icon: siTelegram, label: "Telegram", bg: "#229ED9", url: (u, t) => `https://t.me/share/url?url=${u}&text=${t}` },
  { key: "whatsapp", icon: siWhatsapp, label: "WhatsApp", bg: "#25D366", url: (u, t) => `https://wa.me/?text=${t}%20${u}` },
  { key: "facebook", icon: siFacebook, label: "Facebook", bg: "#1877F2", url: (u) => `https://www.facebook.com/sharer/sharer.php?u=${u}` },
  { key: "vk", icon: siVk, label: "VK", bg: "#0077FF", url: (u, t) => `https://vk.com/share.php?url=${u}&title=${t}` },
  { key: "x", icon: siX, label: "X", bg: "#111111", url: (u, t) => `https://twitter.com/intent/tweet?url=${u}&text=${t}` },
  { key: "instagram", icon: siInstagram, label: "Instagram", bg: "radial-gradient(circle at 30% 107%, #fdf497 0%, #fdf497 5%, #fd5949 45%, #d6249f 60%, #285AEB 90%)" },
  { key: "tiktok", icon: siTiktok, label: "TikTok", bg: "#000000" },
  { key: "more", label: "Altele", bg: "#4B5563" },
];

/** Native file sharing preserves private storage; URL-only sites cannot attach files. */
function ExternalShareBar({ kind, id, preview, capturing }: { kind: ShareKind; id: string; preview: string | undefined; capturing: boolean }) {
  const link = socialShareUrl(kind, id);
  const text = kind === "story" ? "Uită-te la acest story pe EX GAMING" : "Uită-te la această postare pe EX GAMING";
  async function go(e: (typeof EXTERNAL)[number]) {
    if (preview && navigator.share) {
      const data = socialShareData(kind, id, preview);
      if (data.files && navigator.canShare?.({ files: data.files })) {
        try { await navigator.share(data); return; }
        catch (err) { if ((err as Error).name === "AbortError") return; }
      }
    }
    toast.info("Pe acest dispozitiv se trimite doar linkul, fără poză.");
    if (e.url) { window.open(e.url(encodeURIComponent(link), encodeURIComponent(text)), "_blank", "noopener"); return; }
    if (navigator.share) {
      try { await navigator.share({ title: "EX GAMING", text, url: link }); return; } catch (err) { if ((err as Error).name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(link); toast.success(`Link copiat — lipește-l în ${e.label}`); } catch { toast.error("Nu s-a putut copia linkul"); }
  }
  return (
    <div className="flex gap-3 overflow-x-auto pb-1">
      {EXTERNAL.map((e) => (
        <Button variant="ghost" disabled={capturing} key={e.key} aria-label={`Distribuie pe ${e.label}`} onClick={() => void go(e)} className="flex h-auto w-16 shrink-0 flex-col items-center gap-1 p-0">
          <span className="grid h-12 w-12 place-items-center rounded-full text-sm font-bold" style={{ background: e.bg, color: "#fff" }}>{e.icon ? <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" aria-hidden><path d={e.icon.path} /></svg> : "…"}</span>
          <span className="w-full truncate text-center text-xs">{e.label}</span>
        </Button>
      ))}
    </div>
  );
}
