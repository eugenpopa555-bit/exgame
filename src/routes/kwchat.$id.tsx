import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronLeft, Lock, LockOpen, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { StoredAvatar } from "@/components/exg/Img";
import { useFfProfile } from "@/components/exg/FfProfile";

export const Route = createFileRoute("/kwchat/$id")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Chat KW deschis — EX GAMING" },
      { name: "description", content: "Întreabă echipa despre ora, regulile și jucătorii unei cereri KW deschise." },
      { property: "og:title", content: "Chat KW deschis — EX GAMING" },
      { property: "og:description", content: "Întreabă echipa despre ora, regulile și jucătorii unei cereri KW deschise." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: KwLobbyChat,
});

type LobbyMsg = { id: string; body: string; createdAt: string; userId: string; nickname: string | null; avatar: string | null; level: number | null };

function KwLobbyChat() {
  const { id } = Route.useParams();
  const go = useNavigate();
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === "ru" ? ru : ro);
  const { userId, profile: me } = useAuth();
  const qc = useQueryClient();
  const profile = useFfProfile();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const q = useQuery({
    queryKey: ["kw-lobby", id],
    enabled: !!userId,
    refetchInterval: 3000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("kw_lobby_read", { _war: id });
      if (error) throw error;
      return data as { open: boolean; canClose: boolean; messages: LobbyMsg[] };
    },
  });
  const n = q.data?.messages.length ?? 0;
  useEffect(() => end.current?.scrollIntoView({ block: "end" }), [n]);
  async function send() {
    if (!body.trim() || busy) return;
    setBusy(true);
    const { error } = await supabase.rpc("kw_lobby_send", { _war: id, _body: body });
    setBusy(false);
    if (error) {
      toast.error(L("Chatul este închis", "Чат закрыт"));
      return;
    }
    setBody("");
    qc.invalidateQueries({ queryKey: ["kw-lobby", id] });
  }
  async function toggle() {
    const { error } = await supabase.rpc("kw_lobby_set_closed", { _war: id, _closed: !!q.data?.open });
    if (error) toast.error(L("Nu s-a putut", "Не удалось"));
    qc.invalidateQueries({ queryKey: ["kw-lobby", id] });
  }
  const d = q.data;
  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-background">
      <header className="flex shrink-0 items-center gap-2 border-b border-border bg-background/90 px-2 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))]">
        <button onClick={() => (history.length > 1 ? history.back() : go({ to: "/" }))} aria-label={L("Înapoi", "Назад")} className="grid h-11 w-11 place-items-center rounded-full border border-border bg-card">
          <ChevronLeft />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base">⚔️ {L("Chat KW", "Чат KW")}</h1>
          <p className="text-xs text-muted-foreground">{d?.open ? L("Oricine poate scrie", "Писать может любой") : L("Chat închis", "Чат закрыт")}</p>
        </div>
        {d?.canClose && (
          <button onClick={toggle} className="flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-2 text-xs font-semibold">
            {d.open ? <Lock size={14} /> : <LockOpen size={14} />}
            {d.open ? L("Închide chatul", "Закрыть чат") : L("Redeschide", "Открыть")}
          </button>
        )}
      </header>
      <main className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-4">
        {q.isError && <p className="text-center text-muted-foreground">{L("Indisponibil", "Недоступно")}</p>}
        {d && !d.messages.length && <p className="mt-10 text-center text-sm text-muted-foreground">{L("Întreabă la ce oră se joacă, cine joacă și regulile.", "Спроси время, состав и правила.")}</p>}
        {d?.messages.map((m) => {
          const mine = m.userId === userId;
          return (
            <div key={m.id} className={`flex items-end gap-2 ${mine ? "flex-row-reverse" : ""}`}>
              <button onClick={() => profile.open({ userId: m.userId, nickname: m.nickname })} aria-label={m.nickname ?? "Profil"}>
                <StoredAvatar bucket="avatars" path={m.avatar} fallback={(m.nickname ?? "EX").slice(0, 2)} className="h-9 w-9 rounded-md" />
              </button>
              <div className={`max-w-[75%] rounded-2xl px-3.5 py-2 text-sm ${mine ? "bg-primary text-primary-foreground" : "border border-border bg-card"}`}>
                {!mine && <b className="block text-xs text-gold">{m.nickname ?? "EX"} · Nv.{m.level ?? "—"}</b>}
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <span className="block text-[10px] opacity-60">{new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </main>
      <footer className="shrink-0 border-t border-border px-3 pb-[calc(0.6rem+env(safe-area-inset-bottom))] pt-2">
        {d && !d.open ? (
          <p className="py-2 text-center text-sm text-muted-foreground">🔒 {L("Creatorul a închis chatul.", "Создатель закрыл чат.")}</p>
        ) : (
          <form className="flex items-center gap-3" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <StoredAvatar bucket="avatars" path={me?.avatar_url ?? null} fallback={me?.ff_nickname ?? "EX"} className="h-11 w-11 shrink-0 rounded-lg" />
            <div className="flex min-w-0 flex-1 items-center rounded-full border border-border bg-muted/60 pl-5 pr-1.5">
              <input
                value={body}
                maxLength={1000}
                onChange={(e) => setBody(e.target.value)}
                placeholder={L("Scrie un mesaj…", "Напиши сообщение…")}
                className="min-w-0 flex-1 bg-transparent py-3 text-base outline-none"
              />
              {body.trim() && (
                <button type="submit" disabled={busy} aria-label="Send" className="grid h-10 w-10 place-items-center text-primary">
                  <Send size={20} />
                </button>
              )}
            </div>
          </form>
        )}
      </footer>
      {profile.node}
    </div>
  );
}
