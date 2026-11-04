import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { field } from "./ui";

export type KwPlayer = { uid: string; nickname: string; level: number | null; region: string | null; clanName: string | null };

export function rosterOf(v: unknown): KwPlayer[] {
  return Array.isArray(v) ? (v as KwPlayer[]).filter((p) => p && typeof p.uid === "string") : [];
}

/** Read-only list of chosen KW players; tap a player for details. */
export function RosterView({ players, title }: { players: KwPlayer[]; title?: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">{title ?? t("kwRoster")}</p>
      {players.length ? (
        <ul className="grid grid-cols-2 gap-1.5">
          {players.map((p) => {
            const on = open === p.uid;
            return (
              <li key={p.uid} className={on ? "col-span-2" : ""}>
                <button type="button" onClick={() => setOpen(on ? null : p.uid)} className={`w-full rounded-lg border px-2.5 py-2 text-left transition-colors ${on ? "border-primary bg-primary/15" : "border-border bg-background/60"}`}>
                  <p className="truncate text-sm font-semibold">{p.nickname}</p>
                  <p className="text-[11px] text-muted-foreground">ID {p.uid}</p>
                  <p className="text-[11px] font-semibold text-primary">{t("kwLevel")} {p.level ?? "—"}</p>
                  {on && (
                    <div className="mt-2 grid grid-cols-2 gap-1 border-t border-border pt-2 text-[11px]">
                      <span className="text-muted-foreground">{t("kwLevel")}</span><span className="font-semibold">{p.level ?? "—"}</span>
                      <span className="text-muted-foreground">{t("kwServer")}</span><span className="font-semibold">{p.region ?? "—"}</span>
                      <span className="text-muted-foreground">Clan</span><span className="truncate font-semibold">{p.clanName ?? "—"}</span>
                      <span className="text-muted-foreground">ID</span><span className="font-semibold">{p.uid}</span>
                    </div>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">{t("kwRosterNone")}</p>
      )}
    </div>
  );
}

/** Pick N Free Fire IDs; quick-fill from the player's own clan. Names/levels are resolved server-side. */
export function RosterPicker({ size, clanId, value, onChange }: { size: number; clanId: string | null; value: string[]; onChange: (v: string[]) => void }) {
  const { t } = useI18n();
  const mates = useQuery({
    queryKey: ["kw-mates", clanId],
    enabled: !!clanId,
    queryFn: async () => {
      const { data: m } = await supabase.from("clan_members").select("user_id").eq("clan_id", clanId!).eq("status", "active");
      const ids = (m ?? []).map((x) => x.user_id);
      if (!ids.length) return [];
      const { data: ps } = await supabase.from("profiles").select("id, ff_uid, ff_nickname, ff_level").in("id", ids);
      return (ps ?? []).filter((p) => p.ff_uid);
    },
  });
  const slots = Array.from({ length: size }, (_, i) => value[i] ?? "");
  const set = (i: number, v: string) => {
    const next = [...slots];
    next[i] = v.replace(/\D/g, "").slice(0, 15);
    onChange(next);
  };
  const toggle = (uid: string) => {
    if (slots.includes(uid)) return onChange(slots.map((s) => (s === uid ? "" : s)));
    const i = slots.findIndex((s) => !s);
    if (i >= 0) set(i, uid);
  };
  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold">{t("kwRosterPick")} · {size}</p>
      <div className="grid grid-cols-2 gap-1.5">
        {slots.map((s, i) => (
          <input key={i} inputMode="numeric" className={`${field} bg-background/70 py-2 text-sm`} placeholder={`#${i + 1} ID`} value={s} onChange={(e) => set(i, e.target.value)} />
        ))}
      </div>
      {!!mates.data?.length && (
        <div>
          <p className="mb-1 text-[11px] text-muted-foreground">{t("kwRosterClan")}</p>
          <div className="flex flex-wrap gap-1.5">
            {mates.data.map((p) => {
              const on = slots.includes(p.ff_uid!);
              return (
                <button key={p.id} type="button" onClick={() => toggle(p.ff_uid!)} className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background/60"}`}>
                  {p.ff_nickname ?? p.ff_uid} {p.ff_level ? `· ${p.ff_level}` : ""}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
