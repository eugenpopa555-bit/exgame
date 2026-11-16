import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Lock, LockOpen } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { ChatComposer } from "@/components/exg/ChatComposer";
import { useFfProfile } from "@/components/exg/FfProfile";
import { BackButton } from "@/components/exg/BackButton";
import { Button } from "@/components/ui/button";
import { ChatPhoto } from "@/components/exg/ChatMessageMenu";
import { prepareImage, uploadImage } from "@/lib/storage";
import { withChatSession, expiredChatSession } from "@/lib/chat-session";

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

type LobbyMsg = { id: string; body: string; imagePath?: string | null; createdAt: string; userId: string; nickname: string | null; avatar: string | null; level: number | null };

function KwLobbyChat() {
  const { id } = Route.useParams();
  const go = useNavigate();
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === "ru" ? ru : ro);
  const { userId } = useAuth();
  const qc = useQueryClient();
  const profile = useFfProfile();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const sending = useRef(false);
  const end = useRef<HTMLDivElement>(null);
  const q = useQuery({
    queryKey: ["kw-lobby", id, userId],
    enabled: !!userId,
    refetchInterval: 3000,
    queryFn: async () => {
      const { data, error } = await withChatSession(() => supabase.rpc("kw_lobby_read", { _war: id }));
      if (error) throw error;
      return data as { open: boolean; canClose: boolean; messages: LobbyMsg[] };
    },
  });
  const n = q.data?.messages.length ?? 0;
  useEffect(() => end.current?.scrollIntoView({ block: "end" }), [n]);
  function showError(error: { code?: string; message?: string }) {
    toast.error(error.message === 'Closed' ? L('Chatul este închis', 'Чат закрыт') : expiredChatSession(error) ? L('Sesiunea a expirat. Conectează-te din nou.', 'Сессия истекла. Войдите снова.') : L('Mesajul nu s-a trimis. Încearcă din nou.', 'Сообщение не отправлено. Попробуйте снова.'));
  }
  async function send(photo?: File) {
    if ((!body.trim() && !photo) || sending.current || !userId || !q.data?.open) return;
    sending.current = true; setBusy(true);
    try {
      let path: string | null = null;
      if (photo) {
        setUploadProgress(0);
        const image = await prepareImage(photo, 5);
        if (!image) throw new Error('Invalid photo');
        path = await uploadImage('chat-images', `lobby/${id}/${userId}`, image, setUploadProgress);
        if (!path) throw new Error('Upload failed');
      }
      const { error } = await withChatSession(() => path
        ? supabase.rpc('kw_lobby_send_photo', { _war: id, _path: path, _body: body })
        : supabase.rpc('kw_lobby_send', { _war: id, _body: body }));
      if (error) { showError(error); return; }
      setBody('');
      await qc.invalidateQueries({ queryKey: ['kw-lobby', id] });
    } catch { showError({}); }
    finally { sending.current = false; setBusy(false); setUploadProgress(null); }
  }
  async function toggle() {
    const { error } = await withChatSession(() => supabase.rpc("kw_lobby_set_closed", { _war: id, _closed: !!q.data?.open }));
    if (error) toast.error(L("Nu s-a putut", "Не удалось"));
    qc.invalidateQueries({ queryKey: ["kw-lobby", id] });
  }
  const d = q.data;
  return (
    <div className="chat-screen fixed inset-0 z-[80] flex flex-col bg-background">
      <header className="flex shrink-0 items-center gap-2 border-b border-border bg-background/90 px-2 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))]">
        <BackButton onBack={() => (history.length > 1 ? history.back() : void go({ to: "/" }))} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base">⚔️ {L("Chat KW", "Чат KW")}</h1>
          <p className="text-xs text-muted-foreground">{d?.open ? L("Oricine poate scrie", "Писать может любой") : L("Chat închis", "Чат закрыт")}</p>
        </div>
        {d?.canClose && (
          <Button variant="outline" size="sm" onClick={() => void toggle()} disabled={busy} className="shrink-0 gap-1.5 rounded-full text-xs">
            {d.open ? <Lock size={14} /> : <LockOpen size={14} />}
            {d.open ? L("Închide chatul", "Закрыть чат") : L("Redeschide", "Открыть")}
          </Button>
        )}
      </header>
      <main className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-4">
        {q.isError && <p className="text-center text-muted-foreground">{L("Indisponibil", "Недоступно")}</p>}
        {d && !d.messages.length && <p className="mt-10 text-center text-sm text-muted-foreground">{L("Întreabă la ce oră se joacă, cine joacă și regulile.", "Спроси время, состав и правила.")}</p>}
        {d?.messages.map((m) => {
          const mine = m.userId === userId;
          return (
            <div key={m.id} className={`flex items-end gap-1 ${mine ? "flex-row-reverse" : ""}`}>
              <div className={`dm-bubble min-w-0 max-w-[78%] rounded-2xl px-3.5 py-2 text-sm ${mine ? "bg-primary text-primary-foreground" : "border border-border bg-card"}`}>
                <Button variant="ghost" className="h-auto max-w-full justify-start p-0 text-xs text-secondary" onClick={() => profile.open({ userId: m.userId, nickname: m.nickname })}>{m.nickname ?? "EX"}</Button>
                {m.imagePath && <ChatPhoto path={m.imagePath} />}
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <span className="block text-[10px] opacity-60">{new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </main>
      <footer className="shrink-0 border-t border-border bg-background/95 px-3 pb-[calc(0.6rem+env(safe-area-inset-bottom))] pt-2">
        {d && !d.open ? (
          <p className="py-2 text-center text-sm text-muted-foreground">🔒 {L("Creatorul a închis chatul.", "Создатель закрыл чат.")}</p>
        ) : (
          <ChatComposer value={body} onChange={setBody} onSend={() => void send()} onPhoto={f => { if (f) void send(f); }} uploadProgress={uploadProgress} disabled={busy || !userId || !d?.open} maxLength={1000} />
        )}
      </footer>
      {profile.node}
    </div>
  );
}
