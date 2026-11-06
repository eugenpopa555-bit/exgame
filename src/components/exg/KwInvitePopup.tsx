import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { respondKwRoomInvite } from "@/lib/exg.functions";

type Invite = { war_id: string; role: string; nickname: string | null };
const VISIBLE_MS = 10_000;

/** Short on-screen request to join a KW room; ignored invites stay pending. */
export function KwInvitePopup() {
  const { userId } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const respond = useServerFn(respondKwRoomInvite);
  const [inv, setInv] = useState<Invite | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!userId) return;
    const ch = supabase
      .channel(`kwinvite-${userId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "kw_participants", filter: `user_id=eq.${userId}` }, (p) => {
        const r = p.new as Invite & { status?: string };
        if (r?.status === "invited") setInv({ war_id: r.war_id, role: r.role, nickname: r.nickname });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [userId]);

  useEffect(() => {
    if (!inv) return;
    const h = setTimeout(() => setInv(null), VISIBLE_MS);
    return () => clearTimeout(h);
  }, [inv]);

  if (!inv) return null;
  const answer = async (accept: boolean) => {
    setBusy(true);
    try {
      const r = await respond({ data: { warId: inv.war_id, accept } });
      if (!r.ok) toast.error(t("error"));
      else if (accept) navigate({ to: "/kwroom/$id", params: { id: inv.war_id } });
      setInv(null);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="kw-invite-pop fixed left-1/2 top-3 z-[80] w-[320px] max-w-[92vw] -translate-x-1/2 p-3" role="alertdialog">
      <p className="text-sm">
        <b className="text-gold">{inv.nickname ?? "—"}</b> {t("kwInvitePopup")} <b>{inv.role === "player" ? t("kwAsPlayer") : t("kwAsSpectator")}</b>
      </p>
      <div className="mt-2 flex gap-2">
        <button disabled={busy} onClick={() => answer(false)} className="flex-1 rounded border border-border py-1.5 text-sm">{t("reject")}</button>
        <button disabled={busy} onClick={() => answer(true)} className="flex-1 rounded bg-primary py-1.5 text-sm font-semibold text-primary-foreground">{t("accept")}</button>
      </div>
      <div className="kw-invite-timer mt-2" style={{ animationDuration: `${VISIBLE_MS}ms` }} />
    </div>
  );
}
