import { useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Search, X, Play } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { StoredAvatar } from "./Img";

export type ShareKind = "story" | "postare";
const SHARE_RE = /https:\/\/exgame\.app\/stiri\/(story|postare)\/([0-9a-f-]{36})/i;

export function shareBody(kind: ShareKind, id: string) {
  return `${kind === "story" ? "📤 Story distribuit" : "📤 Postare distribuită"}\nhttps://exgame.app/stiri/${kind}/${id}`;
}

/** Tappable card for shared stories/posts inside chats; returns null for plain text. */
export function SharedSocialCard({ body }: { body: string }) {
  const m = body.match(SHARE_RE);
  if (!m) return null;
  const kind = (m[1] ?? "").toLowerCase() as ShareKind;
  const id = m[2] ?? "";
  return (
    <Link
      to={kind === "story" ? "/stiri/story/$id" : "/stiri/postare/$id"}
      params={{ id }}
      className="flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 p-2 text-sm font-semibold"
    >
      <span className="grid h-10 w-10 place-items-center rounded-md bg-primary text-primary-foreground"><Play size={18} /></span>
      <span>{kind === "story" ? "Story distribuit" : "Postare distribuită"}<br /><span className="text-xs font-normal text-muted-foreground">Apasă pentru a deschide</span></span>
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
      <main className="flex-1 overflow-y-auto px-3 pb-28">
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
      {picked.size > 0 && (
        <footer className="absolute inset-x-0 bottom-0 bg-background/95 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Button className="w-full" size="lg" disabled={busy} onClick={() => void send()}>
            {busy ? "…" : `Trimite (${picked.size})`}
          </Button>
        </footer>
      )}
    </div>
  );
}
