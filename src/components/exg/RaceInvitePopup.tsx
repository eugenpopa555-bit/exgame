import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { markRaceInvitationRead } from "@/lib/notifications";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { isGameVisible, useGameSchedules } from '@/lib/game-schedule';

type Invite = { room_id: string; role: string; inviter_name: string | null };
const VISIBLE_MS = 10_000;

/** Short on-screen request to join a free demo race; ignored invites stay in Notifications. */
export function RaceInvitePopup() {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === "ru" ? ru : ro);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const schedules = useGameSchedules();
  const [inv, setInv] = useState<Invite | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!userId) return;
    const ch = supabase
      .channel(`raceinvite-${userId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "race_room_members", filter: `user_id=eq.${userId}` }, (p) => {
        const r = p.new as Invite & { status?: string };
        if (r?.status === "invited") setInv({ room_id: r.room_id, role: r.role, inviter_name: r.inviter_name });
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

  if (!inv || !isGameVisible(schedules.data, 'diamond-racing')) return null;
  const answer = async (accept: boolean) => {
    setBusy(true);
    try {
      const { data } = await supabase.rpc("respond_race_invite", { _room: inv.room_id, _accept: accept });
      if (data !== "ok") toast.error(L("Cursa nu mai este disponibilă", "Гонка уже недоступна"));
      else {
          if (userId) await markRaceInvitationRead(qc, userId, inv.room_id);
        if (accept) navigate({ to: "/gaming/race-room/$id", params: { id: inv.room_id } });
      }
      setInv(null);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="kw-invite-pop fixed left-1/2 top-3 z-[80] w-[320px] max-w-[92vw] -translate-x-1/2 p-3" role="alertdialog">
      <p className="text-sm">
        🏁 <b className="text-gold">{inv.inviter_name ?? "—"}</b> {L("te cheamă la o cursă DEMO", "зовёт тебя в ДЕМО-гонку")} <b>{inv.role === "player" ? L("ca pilot", "пилотом") : L("ca spectator", "зрителем")}</b>
      </p>
      <div className="mt-2 flex gap-2">
        <button disabled={busy} onClick={() => answer(false)} className="flex-1 rounded border border-border py-1.5 text-sm">{L("Refuz", "Отказ")}</button>
        <button disabled={busy} onClick={() => answer(true)} className="flex-1 rounded bg-primary py-1.5 text-sm font-semibold text-primary-foreground">{L("Accept", "Принять")}</button>
      </div>
      <div className="kw-invite-timer mt-2" style={{ animationDuration: `${VISIBLE_MS}ms` }} />
    </div>
  );
}
